#!/usr/bin/env bash
# Export character sprite sheets (PNG + JSON) for the client.
# Usage: tools/aseprite/export.sh            # every art/characters/*.aseprite
#        tools/aseprite/export.sh ox snake   # only these ids
# Override the Aseprite binary with ASEPRITE=/path/to/aseprite.
#
# Output: apps/client/src/assets/sprites/<id>.png + <id>.json
#   - JSON hash format with frameTags (tag = animation name)
#   - the guide layer is never exported
#   - no trimming: every frame stays 64×64 so the anchor is fixed
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/art/characters"
OUT="$ROOT/apps/client/src/assets/sprites"
ASEPRITE="${ASEPRITE:-/Applications/Aseprite.app/Contents/MacOS/aseprite}"

if [[ $# -gt 0 ]]; then
  files=()
  for id in "$@"; do files+=("$SRC/$id.aseprite"); done
else
  shopt -s nullglob
  files=("$SRC"/*.aseprite)
fi

if [[ ${#files[@]} -eq 0 ]]; then
  echo "nothing to export in $SRC" >&2
  exit 1
fi

for file in "${files[@]}"; do
  [[ -f "$file" ]] || { echo "missing: $file" >&2; exit 1; }
done

mkdir -p "$OUT"

for file in "${files[@]}"; do
  id="$(basename "$file" .aseprite)"
  "$ASEPRITE" -b \
    --ignore-layer guide \
    "$file" \
    --sheet "$OUT/$id.png" \
    --data "$OUT/$id.json" \
    --format json-hash \
    --sheet-type packed \
    --shape-padding 2 \
    --list-tags \
    --filename-format "{title}_{frame}" \
    >/dev/null
  echo "exported $id → ${OUT#"$ROOT"/}/$id.{png,json}"
done
