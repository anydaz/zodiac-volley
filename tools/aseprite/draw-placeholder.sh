#!/usr/bin/env bash
# Draw placeholder frames into art/characters/<id>.aseprite (created by new-character.sh).
# Usage: tools/aseprite/draw-placeholder.sh <id> [--force]
#   --force replaces existing drawing on body/details/fx (the guide layer is kept).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TOOLS="$ROOT/tools/aseprite"
ASEPRITE="${ASEPRITE:-/Applications/Aseprite.app/Contents/MacOS/aseprite}"

id="${1:-}"
if [[ -z "$id" ]]; then
  echo "usage: $0 <id> [--force]" >&2
  exit 1
fi
force=0
[[ "${2:-}" == "--force" ]] && force=1

file="$ROOT/art/characters/$id.aseprite"
[[ -f "$file" ]] || { echo "missing $file (run new-character.sh $id first)" >&2; exit 1; }

"$ASEPRITE" -b \
  --script-param id="$id" \
  --script-param spec="$TOOLS/spec.json" \
  --script-param characters="$TOOLS/characters.json" \
  --script-param file="$file" \
  --script-param force="$force" \
  --script "$TOOLS/draw-placeholder.lua"
