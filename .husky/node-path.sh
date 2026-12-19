# Sourced by the git hooks below. Puts a version-managed node on PATH.
#
# GUI git clients (Tower, SourceTree, GitHub Desktop, JetBrains, VS Code) do not
# load your shell profile, so a node installed via nvm/fnm/volta/asdf is invisible
# to them and hooks abort with "npx: command not found" (exit 127).
#
# No-op when node is already on PATH, so terminal commits pay nothing.
# For a setup this does not cover, add your own ~/.config/husky/init.sh.

command -v node >/dev/null 2>&1 && return 0

# nvm - resolve the "default" alias (often a bare major like "22") to a real dir
_nvm="${NVM_DIR:-$HOME/.nvm}"
if [ -d "$_nvm/versions/node" ]; then
  _alias=$(cat "$_nvm/alias/default" 2>/dev/null)
  _bin=''
  [ -n "$_alias" ] && _bin=$(ls -d "$_nvm/versions/node/v${_alias#v}"* 2>/dev/null | sort -V 2>/dev/null | tail -1)
  [ -z "$_bin" ] && _bin=$(ls -d "$_nvm/versions/node/v"* 2>/dev/null | sort -V 2>/dev/null | tail -1)
  if [ -n "$_bin" ] && [ -x "$_bin/bin/node" ]; then
    PATH="$_bin/bin:$PATH"
    export PATH
  fi
fi

# volta / asdf / fnm / homebrew / system
if ! command -v node >/dev/null 2>&1; then
  for _p in \
    "$HOME/.volta/bin" \
    "$HOME/.asdf/shims" \
    "$HOME/Library/Application Support/fnm/aliases/default/bin" \
    "$HOME/.local/share/fnm/aliases/default/bin" \
    /opt/homebrew/bin \
    /usr/local/bin
  do
    if [ -x "$_p/node" ]; then
      PATH="$_p:$PATH"
      export PATH
      break
    fi
  done
fi

unset _nvm _alias _bin _p
