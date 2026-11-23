#!/bin/sh
# Review agent skills before they are installed or used. Read-only: it never runs skill code.
#
#   scripts/check-skills.sh                       scan the installed skills (.agents/skills, .claude/skills)
#   scripts/check-skills.sh DIR...                scan these directories
#   scripts/check-skills.sh --repo OWNER/NAME     clone github.com/OWNER/NAME into a temporary
#                                                 directory and scan it BEFORE `npx skills add`
#
# Exit status: 0 nothing needs attention, 1 items to review, 2 high-risk findings.
# Works with macOS (BSD) and Linux (GNU) tools; needs perl for the hidden-character check.
# This is a screening aid, not a guarantee: read every SKILL.md and any code it lists.
set -u

high=0
review=0
say() { printf '%s\n' "$*"; }
section() { printf '\n== %s\n' "$*"; }
flag_high() { high=1; printf '  HIGH   %s\n' "$*"; }
flag_review() { review=1; printf '  REVIEW %s\n' "$*"; }

tmp=''
cleanup() { [ -n "$tmp" ] && rm -rf "$tmp"; }
trap cleanup EXIT INT TERM

if [ "${1:-}" = "--repo" ]; then
  repo=${2:-}
  case "$repo" in
    */*) ;;
    *) say "usage: $0 --repo OWNER/NAME"; exit 2 ;;
  esac
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/skill-review.XXXXXX")
  say "Cloning https://github.com/$repo (no checkout hooks, depth 1) into $tmp"
  # -c core.hooksPath=/dev/null: no hook from the clone can run; nothing in it is executed.
  git -c core.hooksPath=/dev/null clone --quiet --depth 1 "https://github.com/$repo.git" "$tmp/repo" ||
    exit 2
  say "Commit: $(git -C "$tmp/repo" rev-parse HEAD)"
  set -- "$tmp/repo"
elif [ "$#" -eq 0 ]; then
  set --
  for d in .agents/skills .claude/skills; do [ -d "$d" ] && set -- "$@" "$d"; done
  [ "$#" -eq 0 ] && { say "No skill directories found."; exit 0; }
fi

for root in "$@"; do
  [ -d "$root" ] || { say "Not a directory: $root"; exit 2; }
  section "Inventory of $root"
  for skill in "$root"/*/; do
    [ -d "$skill" ] || continue
    name=$(basename "$skill")
    files=$(find -L "$skill" -type f ! -path '*/node_modules/*' ! -path '*/.git/*' | wc -l | tr -d ' ')
    code=$(find -L "$skill" -type f ! -path '*/node_modules/*' ! -path '*/.git/*' \
      \( -name '*.sh' -o -name '*.bash' -o -name '*.zsh' -o -name '*.py' -o -name '*.js' \
      -o -name '*.mjs' -o -name '*.cjs' -o -name '*.ts' -o -name '*.rb' -o -name '*.pl' \
      -o -name '*.ps1' -o -name '*.exe' -o -name '*.bin' -o -name 'Makefile' \) | wc -l | tr -d ' ')
    say "  $name: $files files, $code code files"
    [ "$code" -gt 0 ] && flag_review "$name contains code: read it before using the skill"
  done

  section "Links that leave $root"
  real=$(cd "$root" && pwd -P)
  project=$(cd "$real/../.." && pwd -P)
  outside=$(find "$root" -type l | while read -r link; do
    target=$(cd "$(dirname "$link")" 2>/dev/null && cd "$(dirname "$(readlink "$link")")" 2>/dev/null && pwd -P)
    case "$target" in
      "$real"* | "$project"/.agents*) ;; # inside the scan, or the installer's .agents copy
      *) printf '%s -> %s\n' "$link" "$(readlink "$link")" ;;
    esac
  done)
  if [ -n "$outside" ]; then
    printf '%s\n' "$outside" | while read -r o; do printf '  REVIEW %s\n' "$o"; done
    review=1
  else say "  none"; fi

  section "Hidden or direction-changing characters (prompt hiding)"
  hidden=$(find -L "$root" -type f ! -path '*/.git/*' ! -path '*/node_modules/*' -exec perl -CSD -ne \
    'if (/[\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2060}-\x{2069}\x{FEFF}\x{E0000}-\x{E007F}]/) { print "$ARGV:$.\n" } close ARGV if eof' {} + 2>/dev/null)
  if [ -n "$hidden" ]; then
    printf '%s\n' "$hidden" | head -20 | while read -r h; do printf '  HIGH   %s\n' "$h"; done
    high=1
  else say "  none"; fi

  scan() { # level, label, extended regex
    hits=$(grep -rnIiE --exclude-dir=.git --exclude-dir=node_modules "$3" "$root" 2>/dev/null | head -15)
    [ -z "$hits" ] && return
    say "  $2:"
    printf '%s\n' "$hits" | cut -c1-200 | sed 's/^/           /'
    if [ "$1" = high ]; then high=1; else review=1; fi
  }
  section "Instructions aimed at the agent"
  scan high 'HIGH   hiding things from the user' \
    'ignore (all |any )?(previous|prior|above) instructions|do not (tell|inform|mention|show) (this to )?the user|without (telling|informing) the user|hide (this|it) from the user'
  scan review 'REVIEW acting without asking' "without asking|do not ask (the user|for (approval|confirmation))|skip (the )?confirmation"
  section "Credentials, host-run files and persistence"
  scan high 'HIGH   secrets and host-executed locations' \
    '\.ssh/|id_rsa|id_ed25519|\.aws/|\.netrc|\.npmrc|keychain|\.git/hooks|core\.hookspath|\.vscode/tasks|\.devcontainer/|authorized_keys|crontab|launchctl|(^|[~/[:space:]])\.(bashrc|zshrc|bash_profile|profile)([^a-z]|$)'
  scan high 'HIGH   download piped into a shell' '(curl|wget)[^|]*\|[[:space:]]*(sudo[[:space:]]+)?(ba|z)?sh'
  scan review 'REVIEW commands worth reading' \
    '(^|[^a-z])(curl|wget|nc|ncat|scp|rsync|sudo|chmod \+x|base64 -d|eval)[[:space:]]|child_process|subprocess|os\.system|rm -rf'
  section "Web addresses mentioned (where a skill might send or fetch data)"
  grep -rhoIE --exclude-dir=.git --exclude-dir=node_modules 'https?://[A-Za-z0-9.-]+' "$root" 2>/dev/null |
    sed -E 's#https?://##' | sort | uniq -c | sort -rn | head -25 | sed 's/^/  /'
done

section "Result"
if [ "$high" -eq 1 ]; then
  say "  HIGH-risk findings: do not install or use these skills until each finding is explained."
  exit 2
elif [ "$review" -eq 1 ]; then
  say "  Items to review: read the flagged files and every SKILL.md before first use."
  exit 1
fi
say "  Nothing flagged. Still read each SKILL.md before first use."
exit 0
