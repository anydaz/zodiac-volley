#!/usr/bin/env bash
# Export the court art (PNG + JSON) for the client.
# Usage: tools/aseprite/export-court.sh            # every art/court/*.aseprite
#        tools/aseprite/export-court.sh net clouds # only these
# Output: apps/client/src/assets/court/<name>.png + <name>.json (json-hash, frame tags).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/art/court"
OUT="$ROOT/apps/client/src/assets/court"
ASEPRITE="${ASEPRITE:-/Applications/Aseprite.app/Contents/MacOS/aseprite}"

if [[ $# -gt 0 ]]; then
  files=()
  for name in "$@"; do files+=("$SRC/$name.aseprite"); done
else
  shopt -s nullglob
  files=("$SRC"/*.aseprite)
fi
[[ ${#files[@]} -gt 0 ]] || { echo "nothing to export in $SRC" >&2; exit 1; }

mkdir -p "$OUT"
for file in "${files[@]}"; do
  [[ -f "$file" ]] || { echo "missing: $file" >&2; exit 1; }
  name="$(basename "$file" .aseprite)"
  "$ASEPRITE" -b \
    "$file" \
    --sheet "$OUT/$name.png" \
    --data "$OUT/$name.json" \
    --format json-hash \
    --sheet-type packed \
    --shape-padding 2 \
    --list-tags \
    --filename-format "{title}_{frame}" \
    >/dev/null
  echo "exported $name → ${OUT#"$ROOT"/}/$name.{png,json}"
done
