#!/usr/bin/env bash
# Export the HUD art (PNG + JSON with slices) for the client.
# Usage: tools/aseprite/export-hud.sh          # every art/hud/*.aseprite
#        tools/aseprite/export-hud.sh font     # only these
# Output: apps/client/src/assets/hud/<name>.png + <name>.json (json-hash, tags, slices).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/art/hud"
OUT="$ROOT/apps/client/src/assets/hud"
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
  # One frame, no packing: slice rects are image coordinates.
  "$ASEPRITE" -b \
    "$file" \
    --sheet "$OUT/$name.png" \
    --data "$OUT/$name.json" \
    --format json-hash \
    --sheet-type horizontal \
    --list-tags \
    --list-slices \
    --filename-format "{title}_{frame}" \
    >/dev/null
  echo "exported $name → ${OUT#"$ROOT"/}/$name.{png,json}"
done

# The menus (Svelte UI) use the same font as a web font.
node "$ROOT/tools/pixel-font/src/cli.ts"
