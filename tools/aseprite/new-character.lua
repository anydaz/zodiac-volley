-- Create a new character .aseprite file from the shared art spec.
--
-- Run through the wrapper (from the repo root):
--   tools/aseprite/new-character.sh <id> [--force]
--
-- Script params (passed by the wrapper):
--   id         character id from characters.json (e.g. "ox")
--   spec       path to spec.json
--   characters path to characters.json
--   out        output .aseprite path
--   force      "1" to overwrite an existing file
--
-- Produces: 64×64 indexed-colour sprite, the character's palette, layers
-- body / details / fx / guide, one empty frame range per tag (optional ones on request) with
-- frame counts from characters.json (`frames`) or the spec defaults, default durations,
-- and a hitbox guide drawn on every frame.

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

local function fileExists(path)
  local f = io.open(path, "r")
  if f then f:close() return true end
  return false
end

local function hexColor(hex)
  local h = hex:gsub("#", "")
  return Color {
    r = tonumber(h:sub(1, 2), 16),
    g = tonumber(h:sub(3, 4), 16),
    b = tonumber(h:sub(5, 6), 16),
    a = 255,
  }
end

-- ---------------------------------------------------------------- inputs

local p = app.params
local id = p.id or fail("missing param: id")
local spec = readJson(p.spec or fail("missing param: spec"))
local data = readJson(p.characters or fail("missing param: characters"))
local out = p.out or fail("missing param: out")

if fileExists(out) and p.force ~= "1" then
  fail(out .. " already exists (use --force to overwrite)")
end

local char
for _, c in ipairs(data.characters) do
  if c.id == id then char = c end
end
if not char then fail("unknown character id '" .. id .. "' (add it to characters.json)") end

-- ---------------------------------------------------------------- palette
-- Index 0 is transparent. Then shared colours, the guide colour, then the
-- character's ramps in spec.paletteSlots order (light, base, shade).

local colors = { Color { r = 0, g = 0, b = 0, a = 0 } }
local function add(hex) colors[#colors + 1] = hexColor(hex) return #colors - 1 end

for _, name in ipairs({ "outline", "white", "glow", "dust" }) do
  add(spec.sharedColors[name])
end
local guideIndex = add(spec.guideColor)
for _, slot in ipairs(spec.paletteSlots) do
  local ramp = char.palette[slot]
  if ramp then
    for _, hex in ipairs(ramp) do add(hex) end
  end
end

-- ---------------------------------------------------------------- sprite

local W, H = spec.frame.width, spec.frame.height
local sprite = Sprite(W, H, ColorMode.INDEXED)
sprite.transparentColor = 0

local palette = Palette(#colors)
for i, c in ipairs(colors) do palette:setColor(i - 1, c) end
sprite:setPalette(palette)

-- Layers, bottom to top. The sprite starts with one layer: reuse it.
local layers = {}
for i, name in ipairs(spec.layers) do
  local layer = (i == 1) and sprite.layers[1] or sprite:newLayer()
  layer.name = name
  layers[name] = layer
end
local guide = layers[spec.guideLayer]
guide.opacity = 110

-- Frames first, then tags: Aseprite stretches a tag when a frame is appended
-- right after its last frame, so tags must be created once all frames exist.
local frameNo = 1
local tagRanges = {}
-- characters.json may set a frame count per tag (`frames`); otherwise the spec default.
-- Optional tags (one animal's skill poses) exist only when characters.json asks for them.
for _, t in ipairs(spec.tags) do
  local count = (char.frames and char.frames[t.name]) or (not t.optional and t.default) or nil
  if count then
    if count < t.frames[1] or count > t.frames[2] then
      fail(string.format("%s: %d %s frames, allowed %d-%d", id, count, t.name, t.frames[1], t.frames[2]))
    end
    local first = frameNo
    for _ = 1, count do
      if frameNo > 1 then sprite:newEmptyFrame() end
      sprite.frames[frameNo].duration = t.durationMs / 1000
      frameNo = frameNo + 1
    end
    tagRanges[#tagRanges + 1] = { first = first, last = frameNo - 1, spec = t }
  end
end
for _, r in ipairs(tagRanges) do
  local tag = sprite:newTag(r.first, r.last)
  tag.name = r.spec.name
  if not r.spec.loop then pcall(function() tag.repeats = 1 end) end
end

-- ---------------------------------------------------------------- hitbox guide
-- Hitbox radius in art px = (base + perSize * size) / scale. Centre is one
-- radius above the feet (anchor), or radius * diveCentreFactor while diving.

local scale = spec.scale
local radius = (spec.hitbox.base + spec.hitbox.perSize * char.size) / scale
local ax, ay = spec.anchor.x, spec.anchor.y

local function guideImage(centreY)
  local img = Image(W, H, ColorMode.INDEXED)
  img:clear(0)
  local function plot(x, y)
    if x >= 0 and x < W and y >= 0 and y < H then img:drawPixel(x, y, guideIndex) end
  end
  -- Circle outline (sampled by angle, dense enough for r <= 32).
  for step = 0, 719 do
    local a = step * math.pi / 360
    plot(math.floor(ax + radius * math.cos(a) + 0.5), math.floor(centreY + radius * math.sin(a) + 0.5))
  end
  -- Ground line under the feet (dotted) and anchor cross.
  for x = 0, W - 1, 2 do plot(x, ay + 1) end
  for d = -2, 2 do plot(ax + d, ay) plot(ax, ay + d) end
  return img
end

local standing = guideImage(ay - radius)
local diving = guideImage(ay - radius * spec.hitbox.diveCentreFactor)

for _, r in ipairs(tagRanges) do
  local img = (r.spec.hitbox == "dive") and diving or standing
  for f = r.first, r.last do
    sprite:newCel(guide, f, img, Point(0, 0))
  end
end

guide.isEditable = false
app.activeLayer = layers.body

sprite:saveAs(out)
print(string.format("created %s: %s, size %d, hitbox radius %.0f art px, %d frames, %d colours",
  out, char.name, char.size, radius, #sprite.frames, #colors))
