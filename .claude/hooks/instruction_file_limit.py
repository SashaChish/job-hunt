#!/usr/bin/env python3
"""PreToolUse hook: keep every instruction file under its ceiling.

A ceiling is in characters. It is refused only when the edit does not make the
file smaller, so a file over its ceiling can always be cut. The line limit of
CLAUDE.md is the number in its sentence "CLAUDE.md stays under N lines".

A write from the shell is refused instead of measured: the shell gives no text
to measure before the file has changed.
"""
import json
import os
import re
import sys
from pathlib import Path, PurePath

DEFAULT_LINE_LIMIT = 100
LINE_LIMIT = re.compile(r"CLAUDE\.md stays under (\d+) lines")
CEILINGS = (
    ("CLAUDE.md", 9000),
    ("README.md", 2500),
    ("docs/architecture.md", 9000),
    ("docs/theme.md", 6500),
    ("docs/", 3000),
    (".claude/rules/", 6500),
    (".claude/skills/", 3500),
)

INSTRUCTION_PATH = (
    r"(?<![\w-])(?:[\w.-]+/)*"
    r"(?:CLAUDE\.md|README\.md|docs/[\w./-]+\.md|\.claude/(?:rules|skills)/[\w./-]+\.md)"
    r"(?!\w|\.\w)"
)
NAMED = re.compile(INSTRUCTION_PATH)
REDIRECT = re.compile(r">{1,2}")
TEE = re.compile(r"\btee\b(?:\s+-\w+)*\s+")
IN_PLACE = re.compile(r"\b(?:sed\s+-i|perl\s+-\w*i|truncate|touch)\b")
COPY = re.compile(r"\b(?:cp|mv)\b")
OPEN_FOR_WRITE = re.compile(r"\bopen\(\s*(?P<target>[^,()]*?)\s*,\s*[\"'][wax]b?[\"']\s*\)")
LITERAL_CHAIN = re.compile(
    r"\b(?:open\(\s*(?P<opened>[^,()]*?)\s*,\s*[\"'][wax]b?[\"']\s*\)|Path\(\s*(?P<made>[^,()]*?)\s*\))"
    r"\s*\.\s*write(?:_text|_bytes)?\s*\("
)
JS_WRITE = re.compile(r"\b(?:writeFile|appendFile)(?:Sync)?\(\s*(?P<target>[^,()]*?)\s*[,)]")
WRITE_CALL = re.compile(r"\.write(?:_text|_bytes)?\(")
NOT_PATH = set(" \t\n\"'`=;|&<>,:()")
SEPARATOR = re.compile(r"(&&|\|\||[;|\n])")


def relative_of(path):
    root = os.environ.get("CLAUDE_PROJECT_DIR")
    if not root:
        return path
    try:
        return PurePath(path).relative_to(PurePath(root)).as_posix()
    except ValueError:
        return ""


def ceiling_of(relative):
    if not relative.endswith(".md"):
        return None
    if relative.startswith(".claude/skills/") and not relative.endswith("/SKILL.md"):
        return None
    for prefix, ceiling in CEILINGS:
        if relative == prefix or relative.startswith(prefix):
            return ceiling
    return None


def result_of(tool, data, current):
    if tool == "Write":
        content = data.get("content")
        return content if isinstance(content, str) else None
    if tool == "Edit":
        old, new = data.get("old_string"), data.get("new_string")
        if not isinstance(old, str) or not old or not isinstance(new, str):
            return None
        return current.replace(old, new) if data.get("replace_all") else current.replace(old, new, 1)
    return None


def edit_problems(tool, data):
    path = data.get("file_path")
    if not isinstance(path, str):
        return []
    target = Path(path)
    try:
        current = target.read_text(encoding="utf-8") if target.is_file() else ""
    except OSError:
        current = ""
    result = result_of(tool, data, current)
    if result is None:
        return []
    relative = relative_of(path)
    problems = []
    if target.name == "CLAUDE.md":
        found = LINE_LIMIT.search(current)
        limit = int(found.group(1)) if found else DEFAULT_LINE_LIMIT
        lines = len(result.splitlines())
        if lines > limit:
            problems.append(
                f"CLAUDE.md would have {lines} lines, and its limit is {limit}. "
                "Move its largest section to a rule, a skill or docs with the skill session-notes, "
                "then edit again. A feature is described on its page in docs/features, never in CLAUDE.md."
            )
    ceiling = ceiling_of(relative)
    if ceiling is not None and len(result) > ceiling and len(result) >= len(current):
        problems.append(
            f"{relative} would have {len(result)} characters, and its ceiling is {ceiling}. "
            "To add a line, cut one or move it to its home, with the skill session-notes."
        )
    return problems


def is_outside_literal(text):
    return bool(text) and text[0] in "\"'" and not NAMED.fullmatch(text.strip("\"'"))


def chain_to_outside(call):
    opened = call.group("opened") or call.group("made")
    return "closed(" if is_outside_literal(opened) else call.group(0)


def in_project(command, found, root):
    """Guards the project's own files only: not a copy elsewhere, nor a skill of the home folder."""
    start = found.start()
    while start > 0 and command[start - 1] not in NOT_PATH:
        start -= 1
    token = command[start : found.end()]
    if token.startswith(("~", "$HOME", "${HOME}")):
        return False
    if token.startswith("/"):
        return token.startswith(root.rstrip("/") + "/")
    return True


def target_after(command, position):
    """The path a redirect or a command writes to, read from where its name starts."""
    while position < len(command) and command[position] in " \t":
        position += 1
    if position >= len(command):
        return ""
    quote = command[position] if command[position] in "\"'" else ""
    if quote:
        end = command.find(quote, position + 1)
        return command[position + 1 : end if end >= 0 else len(command)]
    end = position
    while end < len(command) and command[end] not in " \t\n\"'`;&|<>":
        end += 1
    return command[position:end]


def is_guarded_target(token, root):
    """A path written out in a command: absolute, from the home folder, or relative to the project."""
    token = token.strip("\"'")
    prefix = root.rstrip("/") + "/"
    if token.startswith("$CLAUDE_PROJECT_DIR/"):
        return ceiling_of(token[len("$CLAUDE_PROJECT_DIR/") :]) is not None
    if token.startswith(("~", "$HOME", "${HOME}")):
        return False
    if token.startswith("/"):
        return token.startswith(prefix) and ceiling_of(token[len(prefix) :]) is not None
    return ceiling_of(token) is not None


def writes_a_guarded_file(command, guarded, root):
    targets = [target_after(command, call.end()) for call in REDIRECT.finditer(command)]
    targets += [target_after(command, call.end()) for call in TEE.finditer(command)]
    if any(is_guarded_target(target, root) for target in targets):
        return True
    if any(not is_outside_literal(call.group("target")) for call in JS_WRITE.finditer(command)):
        return True
    # A chain that starts from a path written out in the command writes a file this hook does not guard.
    rest = LITERAL_CHAIN.sub(chain_to_outside, command)
    if any(not is_outside_literal(call.group("target")) for call in OPEN_FOR_WRITE.finditer(rest)):
        return True
    if guarded and WRITE_CALL.search(rest):
        return True
    offset = 0
    for piece in SEPARATOR.split(command):
        start, end = offset, offset + len(piece)
        offset = end
        if not any(start <= named and named_end <= end for named, named_end in guarded):
            continue
        words = piece.split()
        last = words[-1] if words else ""
        if IN_PLACE.search(piece) or (COPY.search(piece) and is_guarded_target(last, root)):
            return True
    return False


def shell_problems(command):
    root = os.environ.get("CLAUDE_PROJECT_DIR", "")
    named = [found for found in NAMED.finditer(command) if in_project(command, found, root)]
    targets = [target_after(command, call.end()) for call in REDIRECT.finditer(command)]
    if not writes_a_guarded_file(command, [found.span() for found in named], root):
        return []
    names = {found.group(0) for found in named}
    names.update(target.strip("\"'") for target in targets if is_guarded_target(target, root))
    return [
        f"{', '.join(sorted(names))} is changed with the Edit or Write tool, "
        "so its size is checked before it is written."
    ]


def main():
    try:
        event = json.load(sys.stdin)
    except ValueError:
        return 0
    tool = event.get("tool_name")
    data = event.get("tool_input")
    if not isinstance(data, dict):
        return 0
    if tool == "Bash":
        command = data.get("command")
        problems = shell_problems(command) if isinstance(command, str) else []
    elif tool in ("Edit", "Write"):
        problems = edit_problems(tool, data)
    else:
        problems = []
    if not problems:
        return 0
    sys.stderr.write("\n".join(problems) + "\n")
    return 2


if __name__ == "__main__":
    sys.exit(main())
