#!/usr/bin/env bash
# Draw the beach court (tools/aseprite/art/court.lua) into art/court/*.aseprite, then export.
# Usage: tools/aseprite/draw-court.sh [--force]
#   --force is required when the files exist: they are replaced, hand edits included.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TOOLS="$ROOT/tools/aseprite"
ASEPRITE="${ASEPRITE:-/Applications/Aseprite.app/Contents/MacOS/aseprite}"
DIR="$ROOT/art/court"

if [[ -f "$DIR/backdrop.aseprite" && "${1:-}" != "--force" ]]; then
  echo "$DIR already has court art; --force replaces it (hand edits included)" >&2
  exit 1
fi
mkdir -p "$DIR"
"$ASEPRITE" -b --script-param dir="$DIR" --script "$TOOLS/art/court.lua"
"$TOOLS/export-court.sh"
