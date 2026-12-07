#!/usr/bin/env zsh
# clean_zsh_history.zsh
#
# Cleans a zsh history file by removing:
#   1. Multiline commands (any entry spanning more than one line, whether
#      or not its lines end with "\")
#   2. Commands that start with a space or tab
#   3. Duplicate commands that differ only by quotes/whitespace
#      (cat x, cat "x" and cat 'x' collapse to a single entry).
#      The MOST RECENT occurrence is kept; order is preserved.
#
# Usage:
#   ./clean_zsh_history.zsh [-n|--dry-run] [history_file]
#
# Defaults to ${HISTFILE:-~/.zsh_history}. A timestamped backup is made
# before the file is changed. Close other zsh sessions first, or they may
# overwrite the cleaned file when they exit.

dry_run=0
if [[ "${1:-}" == "-n" || "${1:-}" == "--dry-run" ]]; then
	dry_run=1
	shift
fi

hist="${1:-${HISTFILE:-$HOME/.zsh_history}}"

if [[ ! -f "$hist" ]]; then
	print -u2 "History file not found: $hist"
	exit 1
fi

# Extended format (": <timestamp>:<elapsed>;command") lets us find entry
# boundaries exactly: any line WITHOUT that header belongs to the previous
# entry. Plain-format files have no headers, so fall back to trailing "\".
ext=0
if LC_ALL=C grep -qE '^: [0-9]+:[0-9]+;' "$hist"; then
	ext=1
fi

tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT

# LC_ALL=C: zsh stores non-ASCII bytes in a "metafied" form, so treat the
# file as raw bytes rather than risk mangling it as UTF-8.
LC_ALL=C awk -v ext="$ext" '
  # Does the line end with an odd number of backslashes (a continuation)?
  function continues(s) {
    if (match(s, /\\+$/)) return (RLENGTH % 2 == 1)
    return 0
  }

  # Strip the extended-history header, leaving just the command text.
  function cmd_of(rec,   c) {
    c = rec
    sub(/^: [0-9]+:[0-9]+;/, "", c)
    return c
  }

  # Normalize a command into a comparison key.
  function make_key(rec,   k) {
    k = cmd_of(rec)
    gsub(/["\047]/, "", k)             # drop single and double quotes
    gsub(/[ \t]+/, " ", k)             # collapse whitespace
    sub(/^ /, "", k); sub(/ $/, "", k)
    return k
  }

  # Decide what to do with the finished entry in cur / nlines.
  function flush(   c) {
    if (!have) return
    total++
    have = 0
    if (nlines > 1)            { multi++; return }
    c = cmd_of(cur)
    if (c ~ /^[ \t]/)          { spaced++; return }
    n++
    recs[n] = cur
    keys[n] = make_key(cur)
    last[keys[n]] = n                  # remember latest occurrence
  }

  {
    if (ext) {
      if ($0 ~ /^: [0-9]+:[0-9]+;/ || !have) {
        flush()
        cur = $0; nlines = 1; have = 1
      } else {
        cur = cur "\n" $0; nlines++
      }
    } else {
      if (!have) { cur = $0; nlines = 1; have = 1 }
      else       { cur = cur "\n" $0; nlines++ }
      if (!continues($0)) flush()
    }
  }

  END {
    flush()
    for (i = 1; i <= n; i++) {
      if (last[keys[i]] == i) { print recs[i]; kept++ }
    }
    printf "total=%d multiline_removed=%d space_prefixed_removed=%d duplicates_removed=%d kept=%d\n",
           total, multi, spaced, n - kept, kept > "/dev/stderr"
  }
' "$hist" >"$tmp"

if ((dry_run)); then
	print -u2 "Dry run: no changes written to $hist"
	exit 0
fi

backup="${hist}.bak.$(date +%Y%m%d-%H%M%S)"
cp -p "$hist" "$backup"
cat "$tmp" >"$hist"
print -u2 "Cleaned $hist (backup: $backup)"
