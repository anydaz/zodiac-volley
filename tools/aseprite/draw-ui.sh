#!/usr/bin/env bash
# Draw the menu frames (tools/aseprite/art/ui.lua) into art/ui/*.aseprite, then export.
# Usage: tools/aseprite/draw-ui.sh [--force]
#   --force is required when the files exist: they are replaced, hand edits included.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TOOLS="$ROOT/tools/aseprite"
ASEPRITE="${ASEPRITE:-/Applications/Aseprite.app/Contents/MacOS/aseprite}"
DIR="$ROOT/art/ui"

if [[ -f "$DIR/card.aseprite" && "${1:-}" != "--force" ]]; then
  echo "$DIR already has menu frames; --force replaces them (hand edits included)" >&2
  exit 1
fi
mkdir -p "$DIR"
"$ASEPRITE" -b --script-param dir="$DIR" --script "$TOOLS/art/ui.lua"
"$TOOLS/export-ui.sh"
