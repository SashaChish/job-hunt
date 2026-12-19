#!/usr/bin/env bash
# Verifies that Prettier, oxlint, stylelint, commitlint and the Husky hooks work on this machine.
# Run after cloning:  pnpm check:code-quality-setup

set -u

PASS=0
WARN=0
FAIL=0

if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then
  G=$'\033[32m'; Y=$'\033[33m'; R=$'\033[31m'; B=$'\033[1m'; N=$'\033[0m'
else
  G=''; Y=''; R=''; B=''; N=''
fi

# The live hook test below stages a throwaway file. Clean it up on every exit
# path - success, failure, or an interrupt - so a half-finished run never leaves
# a stray file staged in the developer's index.
TMP_CHECK_FILE=''
cleanup_tmp() {
  [ -n "$TMP_CHECK_FILE" ] || return 0
  git restore --staged "$TMP_CHECK_FILE" >/dev/null 2>&1 ||
    git reset -q HEAD "$TMP_CHECK_FILE" >/dev/null 2>&1
  rm -f "$TMP_CHECK_FILE"
  TMP_CHECK_FILE=''
}
# INT/TERM must exit after cleaning up, or Ctrl+C would only kill the running
# check and the script would carry on with the next one.
trap cleanup_tmp EXIT
trap 'cleanup_tmp; exit 130' INT
trap 'cleanup_tmp; exit 143' TERM

ok()   { printf '  %s✓%s %s\n' "$G" "$N" "$1"; PASS=$((PASS + 1)); }
warn() { printf '  %s!%s %s\n' "$Y" "$N" "$1"; [ $# -gt 1 ] && printf '      %s\n' "$2"; WARN=$((WARN + 1)); }
bad()  { printf '  %s✗%s %s\n' "$R" "$N" "$1"; [ $# -gt 1 ] && printf '      %s\n' "$2"; FAIL=$((FAIL + 1)); }
head_() { printf '\n%s%s%s\n' "$B" "$1" "$N"; }

cd "$(dirname "$0")/.." || exit 1

printf '%sChecking local tooling setup%s\n' "$B" "$N"

# ---------------------------------------------------------------- environment
head_ 'Environment'

node_version=$(node -p 'process.versions.node' 2>/dev/null)
node_major=${node_version%%.*}
node_minor=$(printf '%s' "$node_version" | cut -d. -f2)
# The major from the first line of .nvmrc ("24", "v24.1.0"); empty when the file
# is missing or holds an alias such as lts/iron.
want_major=$(sed -n '1s/^[[:space:]]*v\{0,1\}\([0-9][0-9]*\).*/\1/p' .nvmrc 2>/dev/null)

node_patch=$(printf '%s' "$node_version" | cut -d. -f3)

# Astro 7 needs >=22.23.4, the engines field of package.json (lint-staged 16 needs >=20.17, already covered).
node_supported() {
  [ "$node_major" -ge 23 ] ||
    { [ "$node_major" -eq 22 ] && [ "$node_minor" -gt 23 ]; } ||
    { [ "$node_major" -eq 22 ] && [ "$node_minor" -eq 23 ] && [ "$node_patch" -ge 4 ]; }
}

if [ -z "$node_version" ]; then
  bad 'node not found on PATH'
elif ! node_supported; then
  bad "node v$node_version is too old for Astro 7 (needs >=22.23.4)" 'Run: nvm install && nvm use'
elif [ -z "$want_major" ]; then
  warn "node v$node_version, but no Node major could be read from .nvmrc" \
    'Pin a plain major such as 22 in .nvmrc.'
elif [ "$node_major" = "$want_major" ]; then
  ok "node v$node_version matches .nvmrc ($want_major)"
elif [ "$node_major" -gt "$want_major" ]; then
  warn "node v$node_version, .nvmrc asks for $want_major" 'Newer than pinned - usually fine.'
else
  warn "node v$node_version is older than .nvmrc ($want_major)" 'Run: nvm install && nvm use'
fi

if [ -d node_modules ]; then
  ok 'node_modules present'
else
  bad 'node_modules missing' 'Run: pnpm install'
fi

# Not `[ -d .git ]`: in a worktree or submodule .git is a file.
if git rev-parse --git-dir >/dev/null 2>&1; then
  ok 'git repository found (hooks can be installed)'
else
  bad 'not inside a git repository' 'Downloaded as a ZIP? Hooks only work in a real clone.'
fi

# ----------------------------------------------------------------- hook wiring
head_ 'Husky hook wiring'

hp=$(git config core.hooksPath 2>/dev/null)
if [ "$hp" = '.husky/_' ]; then
  ok 'core.hooksPath = .husky/_'
else
  bad "core.hooksPath = '${hp:-<unset>}' (expected .husky/_)" 'Run: pnpm install  (the prepare script installs husky)'
fi

ghp=$(git config --global core.hooksPath 2>/dev/null)
if [ -z "$ghp" ]; then
  ok 'no global core.hooksPath override'
else
  bad "global core.hooksPath is set to '$ghp'" 'A global hooksPath overrides husky. Unset: git config --global --unset core.hooksPath'
fi

if [ -f .husky/pre-commit ]; then
  ok '.husky/pre-commit exists'
else
  bad '.husky/pre-commit missing'
fi

# Both directions: a non-zero exit alone also happens when commitlint cannot run.
if [ -f .husky/commit-msg ]; then
  if ! printf 'chore: check the commit format\n' | npx --no -- commitlint >/dev/null 2>&1; then
    bad 'commitlint cannot run, or rejects a valid message' \
      "Run: pnpm install  (to see the error: echo 'chore: test' | npx --no -- commitlint)"
  elif printf 'bad message\n' | npx --no -- commitlint >/dev/null 2>&1; then
    bad 'commit-msg hook exists but commitlint accepts anything' 'Check .commitlintrc.json'
  else
    ok '.husky/commit-msg enforces the commit format'
  fi
else
  bad '.husky/commit-msg missing' 'Commit messages are not validated.'
fi

if [ -f .husky/node-path.sh ]; then
  ok '.husky/node-path.sh exists (puts node on PATH for GUI clients)'
else
  bad '.husky/node-path.sh missing' 'Both hooks source it.'
fi

if [ "$(git config blame.ignoreRevsFile 2>/dev/null)" = '.git-blame-ignore-revs' ]; then
  ok 'git blame skips the bulk format commits (.git-blame-ignore-revs)'
else
  warn 'blame.ignoreRevsFile is not set' 'git blame will show the Prettier format commit. Run: pnpm install'
fi

# GUI git clients do not load your shell profile, so a version-managed node is
# invisible to them and a hook aborts with exit 127. Prove it does not, by
# running the real husky entrypoints with a bare PATH. XDG_CONFIG_HOME is passed
# through because husky reads ~/.config/husky/init.sh from it.
bare_path_hook() {
  env -i HOME="$HOME" ${XDG_CONFIG_HOME:+XDG_CONFIG_HOME="$XDG_CONFIG_HOME"} \
    PATH=/usr/bin:/bin:/usr/sbin:/sbin sh "$@" >/dev/null 2>&1
}

report_bare_path() {
  if [ "$2" = '127' ]; then
    bad "$1 hook fails when node is not on the system PATH (exit 127)" \
      'Committing from a GUI client (Tower/SourceTree/GitHub Desktop/JetBrains) will fail. .husky/node-path.sh does not cover your node install - add your own ~/.config/husky/init.sh that exports it.'
  elif [ "$2" = '0' ]; then
    ok "$1 hook survives a bare PATH (GUI git clients will work)"
  else
    warn "$1 hook exited $2 under a bare PATH" 'Not the 127 PATH failure, but worth a look.'
  fi
}

if [ ! -f .husky/_/pre-commit ]; then
  warn 'GUI-client PATH test skipped - husky not installed yet'
else
  if [ -n "$(git diff --cached --name-only 2>/dev/null)" ]; then
    warn 'GUI-client PATH test of pre-commit skipped - you have staged files' \
      'It would run lint-staged against them. Re-run with a clean index.'
  else
    bare_path_hook .husky/_/pre-commit
    report_bare_path pre-commit $?
  fi

  msg_file=$(mktemp)
  printf 'chore: check the commit-msg hook\n' > "$msg_file"
  bare_path_hook .husky/_/commit-msg "$msg_file"
  report_bare_path commit-msg $?
  rm -f "$msg_file"
fi

# ------------------------------------------------------------------ toolchain
head_ 'Toolchain versions'

want_prettier=$(node -p "require('./package.json').devDependencies.prettier" 2>/dev/null)
got_prettier=$(pnpm exec prettier --version 2>/dev/null)
if [ -n "$got_prettier" ]; then
  ok "prettier $got_prettier (package.json asks for $want_prettier)"
else
  bad 'prettier not resolvable from the workspace' 'Run: pnpm install'
fi

for pkg in husky lint-staged oxlint stylelint @commitlint/cli; do
  v=$(node -p "require('./node_modules/$pkg/package.json').version" 2>/dev/null)
  if [ -n "$v" ]; then ok "$pkg $v"; else bad "$pkg not installed"; fi
done

if git check-ignore -q node_modules 2>/dev/null; then
  ok 'node_modules is gitignored'
else
  bad 'node_modules is NOT gitignored' 'lint-staged would pick up lint-staged configs from dependencies.'
fi

# --------------------------------------------------------------------- checks
head_ 'Repository checks (may take a moment)'

if pnpm run --silent format:check >/dev/null 2>&1; then
  ok 'format:check passes'
else
  bad 'format:check fails' 'Run: pnpm format'
fi

if pnpm run --silent lint >/dev/null 2>&1; then
  ok 'lint passes'
else
  bad 'lint fails' 'Run: pnpm lint  to see the errors'
fi

# stylelint checks the CSS files and the style blocks of .astro files, which
# oxlint ignores. The repo has no stylelint problems and the hook enforces it.
if pnpm run --silent stylelint >/dev/null 2>&1; then
  ok 'stylelint passes'
else
  bad 'stylelint reports problems' 'Run: pnpm stylelint  (pnpm stylelint:fix fixes the mechanical ones)'
fi

# ------------------------------------------------------------ live hook test
head_ 'Live pre-commit hook test'

if [ -n "$(git diff --cached --name-only 2>/dev/null)" ]; then
  warn 'skipped - you have staged files' \
    'Running the hook now would reformat them. Re-run with a clean index to test it.'
elif [ ! -d node_modules ] || [ ! -f .husky/pre-commit ]; then
  warn 'skipped - prerequisites above failed'
else
  tmp='src/__setup_check__.ts'
  # Registered with the trap above so the file is unstaged and removed even if
  # the hook fails, or the run is interrupted (Ctrl+C) partway through.
  TMP_CHECK_FILE="$tmp"
  printf 'const  x   =    {a:1,b:2}\nexport default x\n' > "$tmp"
  git add "$tmp" 2>/dev/null
  if sh .husky/pre-commit >/dev/null 2>&1; then
    if [ "$(head -1 "$tmp")" = 'const x = { a: 1, b: 2 };' ]; then
      ok 'hook ran and reformatted the staged file'
    else
      bad 'hook ran but did not reformat' "file still reads: $(head -1 "$tmp")"
    fi
  else
    bad 'hook exited non-zero' 'Run: sh .husky/pre-commit  to see the error'
  fi
  cleanup_tmp
fi

# --------------------------------------------------------------------- result
printf '\n%s%d passed, %d warnings, %d failed%s\n' "$B" "$PASS" "$WARN" "$FAIL" "$N"
if [ "$FAIL" -gt 0 ]; then
  printf '%sSetup is not ready - fix the ✗ items above.%s\n' "$R" "$N"
  exit 1
fi
printf '%sSetup looks good.%s\n' "$G" "$N"
exit 0
