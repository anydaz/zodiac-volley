-- Draw a character's scripted art into its .aseprite file (made by new-character.lua).
--
-- Run through the wrapper (from the repo root):
--   tools/aseprite/draw-art.sh <id> [--force]
--
-- Script params: id, spec, characters, file, kit (art/kit.lua), module (art/<id>.lua).
-- The module returns function(K) -> { tags = { [tag] = { pose, ... } }, draw = function(F, pose, pal) }.
-- Each pose may set `ms` (frame duration). Pose count must match the tag's frame count.

local function fail(msg)
  print("error: " .. msg)
  error(msg)
end

local function readJson(path)
  local f = io.open(path, "r")
  if not f then fail("cannot read " .. path) end
  local text = f:read("a")
  f:close()
  return json.decode(text)
end

local p = app.params
local id = p.id or fail("missing param: id")
local spec = readJson(p.spec or fail("missing param: spec"))
local chars = readJson(p.characters or fail("missing param: characters"))
local K = dofile(p.kit or fail("missing param: kit"))
local art = dofile(p.module or fail("missing param: module"))(K)
local sprite = app.open(p.file or fail("missing param: file")) or fail("cannot open " .. p.file)

local char
for _, c in ipairs(chars.characters) do if c.id == id then char = c end end
if not char then fail("unknown character id " .. id) end

-- palette: hex -> index
local index = {}
local palette = sprite.palettes[1]
for i = 0, #palette - 1 do
  local c = palette:getColor(i)
  if c.alpha > 0 then index[string.format("#%02x%02x%02x", c.red, c.green, c.blue)] = i end
end
local function idx(hex) return index[hex:lower()] or fail("colour " .. hex .. " is not in the palette") end

local pal = { ramps = {} }
for slot, hexes in pairs(char.palette) do pal.ramps[slot] = { idx(hexes[1]), idx(hexes[2]), idx(hexes[3]) } end
for name, hex in pairs(spec.sharedColors) do pal[name] = idx(hex) end

local layers = {}
for _, l in ipairs(sprite.layers) do layers[l.name] = l end

local W, H = spec.frame.width, spec.frame.height
local AX, AY = spec.anchor.x, spec.anchor.y
local drawn = 0
for _, tag in ipairs(sprite.tags) do
  local list = art.tags[tag.name] or fail("no poses for tag " .. tag.name)
  local first, last = tag.fromFrame.frameNumber, tag.toFrame.frameNumber
  if #list ~= last - first + 1 then
    fail(string.format("%s: %d poses but the tag has %d frames (characters.json frames)", tag.name, #list, last - first + 1))
  end
  for f = first, last do
    local pose = list[f - first + 1]
    if pose.ms then sprite.frames[f].duration = pose.ms / 1000 end
    local images = {}
    for _, name in ipairs({ "body", "details", "fx" }) do
      images[name] = Image(W, H, ColorMode.INDEXED)
      images[name]:clear(0)
    end
    local F = K.frame(W, H, AX, AY, pose, pal)
    art.draw(F, pose, pal)
    F.render(images)
    for name, img in pairs(images) do sprite:newCel(layers[name], f, img, Point(0, 0)) end
    drawn = drawn + 1
  end
end

sprite:saveAs(sprite.filename)
print(string.format("drew %d frames into %s", drawn, sprite.filename))
