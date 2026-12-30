---
name: session-notes
description: Records what a later session cannot get from the code or from git, and nothing else. A rule goes to CLAUDE.md or a path-scoped rule, a procedure to a skill, and the decisions and traps of a feature to its page in docs/features. Use when asked to document or record what a session did or learned, or when a change altered a decision or a rule.
---

# Session notes

CLAUDE.md is loaded into every session, and a doc is read to do a job. Whatever they hold that the job does not need is context wasted, so a session records a main change only, each item in one place.

## What is recorded

Each of these is one line, changed in place.

- A new feature, which gets a page of its own in docs/features.
- A new or changed decision, rule, command, limit or trap.
- A line of a map in docs/architecture.md, when a table, an endpoint or a folder of the project was added or removed.

A decision is a choice the code cannot explain: without the line, a session would make another one. A trap is a place where the obvious way breaks something. What the code does is neither: a line that tells what the code does is deleted when the code changes, never updated.

Nothing else is. A fix, a refactor, a restyle, a rename and a new component are shown by the code and by git.

## Steps

1. List what the session changed. Keep only the items under What is recorded. When there are none, write nothing and say so.
2. Ask of each item: what wrong edit would a session make without it? Name the edit. When none can be named, drop the item.
3. Write each item in its home in the table under Where new knowledge goes in CLAUDE.md, once. When it repeats, changes or contradicts a line that is already there, change or remove that line instead of adding another.
4. A new feature starts its page in docs/features from feature-template.md, beside this file.
5. Check at the end.
   - No instruction file is past its ceiling and CLAUDE.md is under 100 lines: the hook in .claude/hooks/ refuses such an edit. To add a line to a file at its ceiling, cut one or move it to its home.
   - A rule is written once. Four repetitions are allowed: the one-line decision in CLAUDE.md that names the file of its rule; a rule about two files that mirror each other, which is stated on each side; a pointer that names where a rule or a page is; and the commands, in CLAUDE.md for a session and in README.md for a person. Any other passage that two of these files share moves to its home.
   - Every path that a changed file names exists.
   - A spec or a review in plans/ whose work the owner accepted is deleted.
   - Search with /usr/bin/grep, for the reason under Gotchas in CLAUDE.md.

## What stays out

- What the code, a test, a hook or a config file shows.
- The history of the project: what a session did, what was done step by step, what an earlier version was, what was weighed before a choice. git has it.
- A reason that is guessed. A decision is written with its reason only where the code, a commit or the owner gave it.
- Versions of packages.

## Writing

- Short sentences in the present tense, as in the other files of the project.
- One line a fact, in every file: the fact, and its reason where the reason is known. A page in docs may hold a table.
- A rule gives the direction and names the file to open for the rest: what that file shows is not written out, not even to prevent a wrong edit.
- No date and no commit hash, in any file: a doc describes the project as it is.
