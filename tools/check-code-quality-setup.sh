#!/usr/bin/env bash

set -u

PASS=0
WARN=0
FAIL=0

if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then
  G=$'\033[32m'; Y=$'\033[33m'; R=$'\033[31m'; B=$'\033[1m'; N=$'\033[0m'
else
  G=''; Y=''; R=''; B=''; N=''
fi

TMP_CHECK_FILE=''
cleanup_tmp() {
  [ -n "$TMP_CHECK_FILE" ] || return 0
  git restore --staged "$TMP_CHECK_FILE" >/dev/null 2>&1 ||
    git reset -q HEAD "$TMP_CHECK_FILE" >/dev/null 2>&1
  rm -f "$TMP_CHECK_FILE"
  TMP_CHECK_FILE=''
}
trap cleanup_tmp EXIT
trap 'cleanup_tmp; exit 130' INT
trap 'cleanup_tmp; exit 143' TERM

ok()   { printf '  %s✓%s %s\n' "$G" "$N" "$1"; PASS=$((PASS + 1)); }
warn() { printf '  %s!%s %s\n' "$Y" "$N" "$1"; [ $# -gt 1 ] && printf '      %s\n' "$2"; WARN=$((WARN + 1)); }
bad()  { printf '  %s✗%s %s\n' "$R" "$N" "$1"; [ $# -gt 1 ] && printf '      %s\n' "$2"; FAIL=$((FAIL + 1)); }
head_() { printf '\n%s%s%s\n' "$B" "$1" "$N"; }

cd "$(dirname "$0")/.." || exit 1

printf '%sChecking local tooling setup%s\n' "$B" "$N"

head_ 'Environment'

node_version=$(node -p 'process.versions.node' 2>/dev/null)
node_major=${node_version%%.*}
node_minor=$(printf '%s' "$node_version" | cut -d. -f2)
want_major=$(sed -n '1s/^[[:space:]]*v\{0,1\}\([0-9][0-9]*\).*/\1/p' .nvmrc 2>/dev/null)

node_patch=$(printf '%s' "$node_version" | cut -d. -f3)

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

if git rev-parse --git-dir >/dev/null 2>&1; then
  ok 'git repository found (hooks can be installed)'
else
  bad 'not inside a git repository' 'Downloaded as a ZIP? Hooks only work in a real clone.'
fi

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

if pnpm run --silent stylelint >/dev/null 2>&1; then
  ok 'stylelint passes'
else
  bad 'stylelint reports problems' 'Run: pnpm stylelint  (pnpm stylelint:fix fixes the mechanical ones)'
fi

head_ 'Live pre-commit hook test'

if [ -n "$(git diff --cached --name-only 2>/dev/null)" ]; then
  warn 'skipped - you have staged files' \
    'Running the hook now would reformat them. Re-run with a clean index to test it.'
elif [ ! -d node_modules ] || [ ! -f .husky/pre-commit ]; then
  warn 'skipped - prerequisites above failed'
else
  tmp='src/__setup_check__.ts'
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

printf '\n%s%d passed, %d warnings, %d failed%s\n' "$B" "$PASS" "$WARN" "$FAIL" "$N"
if [ "$FAIL" -gt 0 ]; then
  printf '%sSetup is not ready - fix the ✗ items above.%s\n' "$R" "$N"
  exit 1
fi
printf '%sSetup looks good.%s\n' "$G" "$N"
exit 0
