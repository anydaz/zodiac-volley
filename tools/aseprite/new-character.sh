#!/usr/bin/env bash
# Create art/characters/<id>.aseprite from the art spec.
# Usage: tools/aseprite/new-character.sh <id> [--force]
# Override the Aseprite binary with ASEPRITE=/path/to/aseprite.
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

mkdir -p "$ROOT/art/characters"

"$ASEPRITE" -b \
  --script-param id="$id" \
  --script-param spec="$TOOLS/spec.json" \
  --script-param characters="$TOOLS/characters.json" \
  --script-param out="$ROOT/art/characters/$id.aseprite" \
  --script-param force="$force" \
  --script "$TOOLS/new-character.lua"
