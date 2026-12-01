#!/usr/bin/env bash
#
# open-in-jetbrains.sh <ide> [--repo <dir>] [--branch <branch-or-ticket>] [target ...]
#
# <ide> is the launcher name: rider, webstorm, idea, pycharm, goland, phpstorm, rubymine,
# clion, datagrip, rustrover, or studio. macOS only.
#
# Opens things in a JetBrains IDE:
#   no target            -> the project: Rider opens the single *.sln at the checkout root
#                           (else the folder), other IDEs open the checkout folder
#   path/to/file:44      -> that file at line 44 (paths relative to the checkout root)
#   path/to/dir-or-file  -> that path
#
# --branch picks the checkout first. It matches branch names and worktree folder names
# (e.g. PROJ-123), exact matches first, then a single partial match. A matching worktree is
# used as is; a branch without one gets a new worktree at .worktrees/<ticket or branch>
# under the main checkout, which is never switched. Worktrees get missing gitignored
# local.settings.json and .env* files copied from the main checkout.
#
# Exit codes: 0 opened, 1 not found, 2 ambiguous, 3 usage or worktree error

set -euo pipefail

case "${1:-}" in
  rider) APP="Rider" ;;
  webstorm) APP="WebStorm" ;;
  idea) APP="IntelliJ IDEA" ;;
  pycharm) APP="PyCharm" ;;
  goland) APP="GoLand" ;;
  phpstorm) APP="PhpStorm" ;;
  rubymine) APP="RubyMine" ;;
  clion) APP="CLion" ;;
  datagrip) APP="DataGrip" ;;
  rustrover) APP="RustRover" ;;
  studio) APP="Android Studio" ;;
  -h|--help) sed -n '2,21p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
  *) echo "usage: open-in-jetbrains.sh <ide> [--repo <dir>] [--branch <ref>] [target ...] (see --help)" >&2; exit 3 ;;
esac
IDE="$1"
shift

REPO="$PWD"
BRANCH=""
TARGETS=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --repo|--branch) [[ $# -ge 2 ]] || { echo "error: $1 needs a value" >&2; exit 3; } ;;
  esac
  case "$1" in
    --repo) REPO="${2/#\~/$HOME}"; shift 2 ;;
    --branch) BRANCH="$2"; shift 2 ;;
    *) TARGETS+=("$1"); shift ;;
  esac
done

if ! ROOT="$(git -C "$REPO" rev-parse --show-toplevel 2>/dev/null)"; then
  echo "error: $REPO is not inside a git repository" >&2
  exit 3
fi

# Prints "worktree<TAB>path<TAB>branch" or "branch<TAB>name<TAB>name" for the single match.
resolve_branch() {
  local ref="$1" worktrees branches candidates exact matches count
  worktrees="$(
    git -C "$ROOT" worktree list --porcelain | awk '
      /^worktree / { if (path != "") print path "\t" branch; path = substr($0, 10); branch = "(no branch)" }
      /^branch /   { branch = substr($0, 8); sub("^refs/heads/", "", branch) }
      END          { if (path != "") print path "\t" branch }
    ' | while IFS=$'\t' read -r path branch; do
      [[ -d "$path" ]] && printf 'worktree\t%s\t%s\n' "$path" "$branch"
    done
  )"
  branches="$(
    {
      git -C "$ROOT" for-each-ref --format='%(refname:short)' refs/heads
      git -C "$ROOT" for-each-ref --format='%(refname:short)' refs/remotes | sed -n 's#^origin/##p' | grep -vx 'HEAD'
    } | sort -u | grep -vxF -f <(cut -f3 <<< "$worktrees") | sed 's/.*/branch\t&\t&/' || true
  )"
  candidates="$(printf '%s\n%s\n' "$worktrees" "$branches" | grep . || true)"

  exact="$(awk -F'\t' -v ref="$ref" '
    { folder = $2; sub(".*/", "", folder) }
    $3 == ref || $2 == ref || tolower(folder) == tolower(ref)
  ' <<< "$candidates")"
  matches="$exact"
  if [[ -z "$exact" ]]; then
    matches="$(awk -F'\t' -v ref="$ref" '
      { folder = $2; sub(".*/", "", folder) }
      index(tolower($3), tolower(ref)) || ($1 == "worktree" && index(tolower(folder), tolower(ref)))
    ' <<< "$candidates")"
  fi

  count="$(grep -c . <<< "$matches" || true)"
  if [[ "$count" -eq 0 ]]; then
    echo "No branch or worktree folder matches '$ref' (run git fetch if it is new)." >&2
    exit 1
  fi
  if [[ "$count" -gt 1 ]]; then
    echo "Ambiguous '$ref'. Candidates:" >&2
    awk -F'\t' '$1 == "worktree" { print "  " $2 "  [" $3 "]"; next } { print "  " $2 }' <<< "$matches" >&2
    echo "Re-run with one exact branch name or worktree path." >&2
    exit 2
  fi
  echo "$matches"
}

copy_missing_local_config() {
  local main="$1" worktree="$2" f
  [[ "$main" == "$worktree" ]] && return
  while IFS= read -r f; do
    [[ -z "$f" ]] && continue
    if [[ -d "$worktree/$(dirname "$f")" && ! -e "$worktree/$f" ]]; then
      cp "$main/$f" "$worktree/$f"
      echo "Copied $f into the worktree"
    fi
  done < <(
    git -C "$main" ls-files --others --ignored --exclude-standard --directory \
      | grep -E '(^|/)(local\.settings\.json|\.env(\.[^/]+)?)$' \
      | grep -vE '(^|/)(bin|obj|node_modules|\.next|dist)/|\.example$' || true
  )
}

CHECKOUT="$ROOT"

if [[ -n "$BRANCH" ]]; then
  resolved="$(resolve_branch "$BRANCH")"
  IFS=$'\t' read -r kind match BRANCH <<< "$resolved"
  MAIN_CHECKOUT="$(git -C "$ROOT" worktree list --porcelain | sed -n '1s/^worktree //p')"
  if [[ "$kind" == "worktree" ]]; then
    CHECKOUT="$match"
  else
    folder="$(grep -oE '[A-Z]+-[0-9]+' <<< "$BRANCH" | head -1 || true)"
    [[ -z "$folder" || -e "$MAIN_CHECKOUT/.worktrees/$folder" ]] && folder="${BRANCH//\//-}"
    CHECKOUT="$MAIN_CHECKOUT/.worktrees/$folder"
    if ! git -C "$MAIN_CHECKOUT" check-ignore -q .worktrees/; then
      echo ".worktrees/" >> "$(git -C "$MAIN_CHECKOUT" rev-parse --path-format=absolute --git-path info/exclude)"
    fi
    if ! add_output="$(git -C "$MAIN_CHECKOUT" worktree add "$CHECKOUT" "$BRANCH" 2>&1)"; then
      echo "error: could not create a worktree for $BRANCH:" >&2
      echo "$add_output" >&2
      exit 3
    fi
    echo "Created worktree $CHECKOUT"
  fi
  echo "On $BRANCH at $CHECKOUT"
  copy_missing_local_config "$MAIN_CHECKOUT" "$CHECKOUT"
fi

if [[ "${#TARGETS[@]}" -eq 0 ]]; then
  TARGETS=("$CHECKOUT")
  if [[ "$IDE" == "rider" ]]; then
    solutions=("$CHECKOUT"/*.sln)
    if [[ -e "${solutions[0]}" && "${#solutions[@]}" -eq 1 ]]; then
      TARGETS=("${solutions[0]}")
    elif [[ -e "${solutions[0]}" ]]; then
      echo "Multiple solutions in $CHECKOUT, pass one as a target:" >&2
      printf '  %s\n' "${solutions[@]##*/}" >&2
      exit 2
    fi
  fi
fi

for target in "${TARGETS[@]}"; do
  target="${target/#\~/$HOME}"
  line=""
  if [[ "$target" =~ ^(.+):([0-9]+)$ ]]; then
    target="${BASH_REMATCH[1]}"
    line="${BASH_REMATCH[2]}"
  fi
  [[ "$target" != /* ]] && target="$CHECKOUT/$target"
  if [[ ! -e "$target" ]]; then
    echo "error: $target does not exist" >&2
    exit 1
  fi
  label="${target#"$CHECKOUT"/}"
  [[ "$target" == "$CHECKOUT" ]] && label="$CHECKOUT"
  if [[ -n "$line" ]]; then
    if ! command -v "$IDE" >/dev/null; then
      echo "error: opening at a line needs the '$IDE' shell launcher on PATH (JetBrains Toolbox > Settings > Tools > Shell scripts)" >&2
      exit 3
    fi
    nohup "$IDE" --line "$line" "$target" >/dev/null 2>&1 &
    echo "Opened $label:$line in $APP"
  else
    open -a "$APP" "$target"
    echo "Opened $label in $APP"
  fi
done
