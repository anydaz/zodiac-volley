#!/usr/bin/env bash
# Draw a character's scripted art (tools/aseprite/art/<id>.lua) into a fresh
# art/characters/<id>.aseprite: recreates the file with new-character.sh (frame counts
# from characters.json), then draws every frame on body / details / fx.
# Usage: tools/aseprite/draw-art.sh <id> [--force]
#   --force is required when the file exists: it is replaced, hand edits included.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TOOLS="$ROOT/tools/aseprite"
ASEPRITE="${ASEPRITE:-/Applications/Aseprite.app/Contents/MacOS/aseprite}"

id="${1:-}"
if [[ -z "$id" ]]; then
  echo "usage: $0 <id> [--force]" >&2
  exit 1
fi
module="$TOOLS/art/$id.lua"
[[ -f "$module" ]] || { echo "no scripted art for '$id' ($module)" >&2; exit 1; }
file="$ROOT/art/characters/$id.aseprite"
if [[ -f "$file" && "${2:-}" != "--force" ]]; then
  echo "$file exists; --force replaces it (hand edits included)" >&2
  exit 1
fi

"$TOOLS/new-character.sh" "$id" --force >/dev/null
"$ASEPRITE" -b \
  --script-param id="$id" \
  --script-param spec="$TOOLS/spec.json" \
  --script-param characters="$TOOLS/characters.json" \
  --script-param file="$file" \
  --script-param kit="$TOOLS/art/kit.lua" \
  --script-param module="$module" \
  --script "$TOOLS/draw-art.lua"
