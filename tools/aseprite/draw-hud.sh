#!/usr/bin/env bash
# Draw the HUD pixel font (tools/aseprite/art/font.lua) into art/hud/font.aseprite, then export.
# Usage: tools/aseprite/draw-hud.sh [--force]
#   --force is required when the file exists: it is replaced, hand edits included.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TOOLS="$ROOT/tools/aseprite"
ASEPRITE="${ASEPRITE:-/Applications/Aseprite.app/Contents/MacOS/aseprite}"
DIR="$ROOT/art/hud"

if [[ -f "$DIR/font.aseprite" && "${1:-}" != "--force" ]]; then
  echo "$DIR/font.aseprite exists; --force replaces it (hand edits included)" >&2
  exit 1
fi
mkdir -p "$DIR"
"$ASEPRITE" -b --script-param file="$DIR/font.aseprite" --script "$TOOLS/art/font.lua"
"$TOOLS/export-hud.sh"
