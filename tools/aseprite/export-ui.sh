#!/usr/bin/env bash
# Export the menu frames as plain PNGs (CSS border-image sources, no sheet data).
# Usage: tools/aseprite/export-ui.sh            # every art/ui/*.aseprite
#        tools/aseprite/export-ui.sh card key   # only these
# Output: apps/client/src/assets/ui/<name>.png
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/art/ui"
OUT="$ROOT/apps/client/src/assets/ui"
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
  "$ASEPRITE" -b "$file" --save-as "$OUT/$name.png" >/dev/null
  echo "exported $name → ${OUT#"$ROOT"/}/$name.png"
done
