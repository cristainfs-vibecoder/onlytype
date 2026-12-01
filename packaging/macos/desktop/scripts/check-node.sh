# Sourced by the pkg scripts and installed management command before Node runs.
runtime_refused() { echo 'Unsafe bundled Node runtime/interpreter refused.' >&2; return 1; }
root_node_path() {
 CHECK_PATH="$1"
 case "$CHECK_PATH" in /*) ;; *) runtime_refused; return 1;; esac
 while :; do
  [ ! -L "$CHECK_PATH" ] || { runtime_refused; return 1; }
  CHECK_OWNER=$(/usr/bin/stat -f '%u' "$CHECK_PATH") || return 1
  CHECK_MODE=$(/usr/bin/stat -f '%OMp%OLp' "$CHECK_PATH") || return 1
  # A root-owned sticky directory (/private/tmp, where Installer extracts the
  # package scripts) is writable by others, but they cannot replace root's entries.
  [ "$CHECK_OWNER" = 0 ] || { runtime_refused; return 1; }
  if [ "$((0$CHECK_MODE & 022))" != 0 ]; then
   [ -d "$CHECK_PATH" ] && [ "$((0$CHECK_MODE & 01000))" != 0 ] || { runtime_refused; return 1; }
  fi
  [ "$CHECK_PATH" != / ] || break
  CHECK_PATH=$(/usr/bin/dirname "$CHECK_PATH")
 done
}
check_node() {
 [ -f "$1" ] && [ -x "$1" ] && [ ! -L "$1" ] || { runtime_refused; return 1; }
 # DESTROOT cannot turn off this check in a root process. Non-root scenario
 # runs verify the same binary/hash without requiring privileged test setup.
 if [ "$(/usr/bin/id -u)" = 0 ]; then root_node_path "$1" || return 1; fi
 CHECK_HASH=$(/usr/bin/shasum -a 256 "$1") || return 1
 [ "${CHECK_HASH%% *}" = @NODE_SHA256@ ] || { runtime_refused; return 1; }
}
