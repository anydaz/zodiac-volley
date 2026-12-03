-- Draw placeholder frames for a character into its existing .aseprite file.
-- The art is a pixel port of the prototype's chibi template: a starting point to
-- prove the pipeline and to paint over, not final art.
--
-- Run through the wrapper (from the repo root):
--   tools/aseprite/draw-placeholder.sh <id> [--force]
--
-- Script params: id, spec, file, force ("1" = overwrite existing drawing).
-- Writes body / details / fx cels for every frame. Never touches the guide layer.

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
local sprite = app.open(p.file or fail("missing param: file"))
if not sprite then fail("cannot open " .. p.file) end

-- ------------------------------------------------------------- palette lookup

local index = {}
do
  local pal = sprite.palettes[1]
  for i = 0, #pal - 1 do
    local c = pal:getColor(i)
    if c.alpha > 0 then index[string.format("#%02x%02x%02x", c.red, c.green, c.blue)] = i end
  end
end
local function idx(hex)
  return index[hex] or fail("colour " .. hex .. " is not in the palette")
end

local chars = readJson(p.characters or fail("missing param: characters"))
local char
for _, c in ipairs(chars.characters) do if c.id == id then char = c end end
if not char then fail("unknown character id " .. id) end

-- ramp name -> { light, base, shade } palette indices
local ramps = {}
for slot, hexes in pairs(char.palette) do
  ramps[slot] = { idx(hexes[1]), idx(hexes[2]), idx(hexes[3]) }
end
local OUTLINE = idx(spec.sharedColors.outline)
local WHITE = idx(spec.sharedColors.white)
local GLOW = idx(spec.sharedColors.glow)
local DUST = idx(spec.sharedColors.dust)

-- ------------------------------------------------------------- layers / guard

local layers = {}
for _, l in ipairs(sprite.layers) do layers[l.name] = l end
for _, name in ipairs({ "body", "details", "fx" }) do
  if not layers[name] then fail("missing layer " .. name) end
end

if p.force ~= "1" then
  for _, cel in ipairs(sprite.cels) do
    if cel.layer.name ~= spec.guideLayer and not cel.image:isEmpty() then
      fail(p.file .. " already has drawing on layer '" .. cel.layer.name ..
        "' (use --force to replace body/details/fx)")
    end
  end
end

-- ------------------------------------------------------------- geometry
-- Template space = the prototype's: feet at (0,0), facing right, y down,
-- ~36 units per hitbox radius. K converts template units to art px and
-- scales with the hitbox, so a bigger size stat gives a bigger animal
-- (0.56 for the Ox, radius 24 art px; the body fills the hitbox diameter).

local W, H = spec.frame.width, spec.frame.height
local AX, AY = spec.anchor.x, spec.anchor.y
local HITBOX_R = (spec.hitbox.base + spec.hitbox.perSize * char.size) / spec.scale
local K = HITBOX_R * 0.56 / 24

-- Pose transform: scale about the feet, rotate about pivot, translate.
local function inversePose(pose)
  local sx, sy = pose.sx or 1, pose.sy or 1
  local rot = pose.rot or 0
  local px, py = pose.pivot and pose.pivot[1] or 0, pose.pivot and pose.pivot[2] or 0
  local dx, dy = pose.dx or 0, pose.dy or 0
  local c, s = math.cos(-rot), math.sin(-rot)
  return function(X, Y)
    -- pixel centre -> template space
    local x, y = (X + 0.5 - AX) / K - dx, (Y + 0.5 - AY) / K - dy
    x, y = x - px, y - py
    x, y = x * c - y * s, x * s + y * c
    x, y = x + px, y + py
    return x / sx, y / sy
  end
end

-- Shape tests in template space. Each returns inside?, u, v (for shading).
local function ellipseTest(cx, cy, rx, ry, rot)
  local c, s = math.cos(-(rot or 0)), math.sin(-(rot or 0))
  return function(x, y)
    local lx, ly = x - cx, y - cy
    lx, ly = lx * c - ly * s, lx * s + ly * c
    local u, v = lx / rx, ly / ry
    return u * u + v * v <= 1, u, v
  end
end

local function curveTest(x0, y0, cx, cy, x1, y1, w)
  local pts = {}
  for i = 0, 24 do
    local t = i / 24
    local a, b, d = (1 - t) ^ 2, 2 * (1 - t) * t, t * t
    pts[#pts + 1] = { a * x0 + b * cx + d * x1, a * y0 + b * cy + d * y1, t }
  end
  local r2 = (w / 2) ^ 2
  return function(x, y)
    for i = 1, #pts - 1 do
      local ax, ay, bx, by = pts[i][1], pts[i][2], pts[i + 1][1], pts[i + 1][2]
      local ex, ey = bx - ax, by - ay
      local t = math.max(0, math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)))
      local qx, qy = ax + ex * t - x, ay + ey * t - y
      -- taper toward the tip
      local taper = 1 - 0.55 * pts[i][3]
      if qx * qx + qy * qy <= r2 * taper * taper then return true, 0, (pts[i][3] - 0.5) end
    end
    return false
  end
end

-- Shape: { test, ramp = "body" | colour = index, outline = bool, layer = "body" }
local function rasterize(images, pose, shape)
  local inv = inversePose(pose)
  local mask, uv = {}, {}
  for Y = 0, H - 1 do
    for X = 0, W - 1 do
      local inside, u, v = shape.test(inv(X, Y))
      if inside then
        mask[Y * W + X] = true
        uv[Y * W + X] = { u, v }
      end
    end
  end
  local img = images[shape.layer or "body"]
  for key in pairs(mask) do
    local X, Y = key % W, key // W
    local edge = not (mask[key - 1] and mask[key + 1] and mask[key - W] and mask[key + W])
      or X == 0 or X == W - 1
    local colour
    if shape.outline ~= false and edge then
      colour = OUTLINE
    elseif shape.colour then
      colour = shape.colour
    else
      local r = ramps[shape.ramp]
      local u, v = uv[key][1], uv[key][2]
      local d = u * 0.55 + v * 0.85 -- light from the top-left
      colour = (d > 0.45 and r[3]) or (d < -0.75 and r[1]) or r[2]
    end
    img:drawPixel(X, Y, colour)
  end
end

local function plot(img, x, y, colour)
  if x >= 0 and x < W and y >= 0 and y < H then img:drawPixel(x, y, colour) end
end

-- ------------------------------------------------------------- characters
-- build(pose) returns the shape list for one frame, back to front.

-- { cx, cy, rx, ry, rot, z }: z = where the arm is drawn in the stack
-- ("torso" = behind the body, "head" = behind the head, "front" = on top).
local ARMS = {
  down    = { 16, -30, 5, 9, 0.6, "front" },
  up      = { 36, -72, 5, 11, 0.7, "front" },   -- spike: smash forward-up
  raised  = { -22, -80, 5, 11, -0.4, "head" },  -- cheering / wind-up, behind the head
  back    = { -24, -50, 5, 10, -0.8, "torso" }, -- spike wind-up
  forward = { 28, -36, 5, 10, 1.3, "front" },
  out     = { 34, -38, 5, 10, 1.4, "front" },
}

-- Shared chibi body (same as the prototype's drawAnimal). Each character adds
-- features: tail (behind everything), back (behind the head), front (on the
-- head), and an eye style.

local function detail(test, colour)
  return { test = test, colour = colour, outline = false, layer = "details" }
end

local EYES = {}
EYES.round = function(add, pose)
  if pose.eyes == "closed" then
    add(detail(ellipseTest(-2, -66, 4, 1.2), OUTLINE))
    add(detail(ellipseTest(17, -66, 4.5, 1.2), OUTLINE))
    return
  end
  add(detail(ellipseTest(-2, -67, 4, 4.5), OUTLINE))
  add(detail(ellipseTest(17, -67, 4.5, 5), OUTLINE))
  add(detail(ellipseTest(-0.8, -68.6, 1.6, 1.6), WHITE))
  add(detail(ellipseTest(18.5, -68.8, 1.8, 1.8), WHITE))
end
EYES.slit = function(add, pose)
  if pose.eyes == "closed" then return EYES.round(add, pose) end
  for _, e in ipairs({ { -2, -67 }, { 18, -67 } }) do
    add { test = ellipseTest(e[1], e[2], 7, 7.5), colour = GLOW, layer = "details" }
    if pose.eyes ~= "glare" then
      add(detail(ellipseTest(e[1] + 1, e[2], 2, 5.5), OUTLINE))
    end
  end
end

local FEATURES = {}

FEATURES.ox = {
  eyes = "round",
  tail = function(add)
    add { test = curveTest(-20, -26, -30, -22, -36, -12, 5), ramp = "dark" }
    add { test = ellipseTest(-37, -10, 4, 6), ramp = "dark" }
  end,
  back = function(add)
    add { test = curveTest(-2, -78, -15, -88, -8, -98, 7), ramp = "accent" }
    add { test = ellipseTest(-17, -68, 9, 4, -0.4), ramp = "body" }
  end,
  front = function(add)
    add { test = curveTest(14, -80, 19, -95, 31, -97, 7), ramp = "accent" }
    add { test = ellipseTest(24, -54, 12, 9), ramp = "cheek" }
    add(detail(ellipseTest(20, -55, 1.8, 2.4), ramps.dark[2]))
    add(detail(ellipseTest(28, -55, 1.8, 2.4), ramps.dark[2]))
  end,
}

FEATURES.snake = {
  eyes = "slit",
  tail = function(add)
    add { test = curveTest(-16, -12, -50, 0, -44, -30, 13), ramp = "body" }
  end,
  -- no feet: a coil of body the snake sits on (shifts with the run "legs")
  legs = function(add, pose, legs)
    local dx = (legs[2][1] - legs[1][1]) * 0.3
    add { test = ellipseTest(-2 + dx, -7, 25, 8), ramp = "body" }
    add { test = ellipseTest(4 - dx, -4, 22, 5), ramp = "body" }
  end,
  back = function() end,
  front = function(add, pose)
    -- scale spots (cheek = darker green)
    for _, sp in ipairs({ { -12, -40, 4, 3 }, { -16, -26, 3.5, 3 }, { -6, -12, 3, 2.5 }, { -10, -76, 4, 3 } }) do
      add { test = ellipseTest(sp[1], sp[2], sp[3], sp[4]), colour = ramps.cheek[2], outline = false }
    end
    if pose.tongue then
      add(detail(curveTest(28, -55, 34, -55, 40, -55, 3.5), ramps.accent[2]))
      add(detail(curveTest(40, -55, 42, -57, 45, -59, 3), ramps.accent[2]))
      add(detail(curveTest(40, -55, 42, -53, 45, -51, 3), ramps.accent[2]))
    end
  end,
}

local function chibi(f)
  return function(pose)
    local s = {}
    local function add(shape) s[#s + 1] = shape end
    local legs = pose.legs or { { 0, 0 }, { 0, 0 } }
    local a = ARMS[pose.arm or "down"]
    local arm = { test = ellipseTest(a[1], a[2], a[3], a[4], a[5]), ramp = "body" }

    f.tail(add, pose)
    if f.legs then
      f.legs(add, pose, legs)
    else
      add { test = ellipseTest(-10 + legs[1][1], -3 + legs[1][2], 10, 5), ramp = "body" }
      add { test = ellipseTest(14 + legs[2][1], -3 + legs[2][2], 10, 5), ramp = "body" }
    end
    if a[6] == "torso" then add(arm) end
    add { test = ellipseTest(0, -30, 23, 26), ramp = "body" }
    add { test = ellipseTest(6, -26, 13, 16), ramp = "belly", outline = false }
    f.back(add, pose)
    if a[6] == "head" then add(arm) end
    add { test = ellipseTest(6, -62, 25, 21), ramp = "body" }
    f.front(add, pose)
    EYES[f.eyes](add, pose)
    if a[6] == "front" then add(arm) end
    return s
  end
end

-- ------------------------------------------------------------- poses
-- One list per tag; frames beyond the list reuse the last pose.
-- dx/dy in template units (y down), rot in radians (positive = lean forward).

local STAND = { legs = { { 0, 0 }, { 0, 0 } } }

-- Generic poses for every character; POSES[id] overrides individual tags.
local DEFAULT_POSES = {
    idle = {
      { },
      { sx = 1.03, sy = 0.97 },
    },
    run = {
      { rot = 0.08, legs = { { -7, 0 }, { 7, -2 } }, fx = "dust-back" },
      { rot = 0.08, dy = -4, legs = { { -2, -3 }, { 2, -3 } } },
      { rot = 0.08, legs = { { 6, -2 }, { -6, 0 } }, fx = "dust-back" },
      { rot = 0.08, dy = -4, legs = { { 2, -3 }, { -2, -3 } } },
    },
    jump = {
      { sx = 0.94, sy = 1.04, arm = "raised", legs = { { -3, 2 }, { 3, 2 } } },
      { arm = "out", legs = { { -2, -6 }, { 2, -6 } } },
      { sx = 0.97, sy = 1.02, arm = "raised", legs = { { -4, 1 }, { 4, 1 } } },
    },
    spike = {
      { rot = -0.18, pivot = { 0, -30 }, arm = "back" },
      { rot = 0.2, pivot = { 0, -30 }, arm = "up", fx = "swoosh" },
      { rot = 0.12, pivot = { 0, -30 }, arm = "forward" },
    },
    ["dive-forward"] = {
      { rot = 0.9, pivot = { 0, -24 }, dx = -6, dy = 4, arm = "forward", legs = { { -4, 0 }, { 0, 0 } } },
      { rot = 1.25, pivot = { 0, -24 }, dx = -20, dy = 10, arm = "forward", legs = { { -6, 0 }, { -2, 0 } }, fx = "dust-front" },
    },
    ["dive-back"] = {
      { rot = -0.8, pivot = { 0, -24 }, dx = 10, dy = 12, arm = "back", legs = { { 0, 0 }, { 4, -2 } } },
      { rot = -1.15, pivot = { 0, -24 }, dx = 16, dy = 16, arm = "back", legs = { { 2, 0 }, { 6, -2 } }, fx = "dust-front" },
    },
    skill = {
      { sx = 1.08, sy = 0.92, arm = "raised", fx = "glow" },
      { sx = 1.04, sy = 0.96, arm = "raised", fx = "glow" },
      { arm = "up", fx = "glow" },
    },
    win = {
      { dy = -6, arm = "raised", eyes = "closed" },
      { arm = "raised", sx = 1.04, sy = 0.96, eyes = "closed" },
    },
    lose = {
      { sx = 1.04, sy = 0.94, rot = 0.1, pivot = { 0, -30 }, eyes = "closed", fx = "sweat" },
      { sx = 1.05, sy = 0.92, rot = 0.12, pivot = { 0, -30 }, eyes = "closed" },
    },
}

local POSES = {
  ox = {
    -- Plow the Field: crouch, lift a hoof, stomp.
    skill = {
      { sx = 1.08, sy = 0.92, arm = "raised", fx = "glow" },
      { rot = -0.12, pivot = { 0, -30 }, arm = "raised", legs = { { 0, 0 }, { 12, -12 } }, fx = "glow" },
      { sx = 1.12, sy = 0.88, arm = "down", fx = "stomp" },
    },
  },
  snake = {
    idle = {
      { },
      { sx = 1.03, sy = 0.97, tongue = true },
    },
    -- Stone Gaze: coil, then a glare that shoots forward.
    skill = {
      { sx = 1.06, sy = 0.94, eyes = "glare", fx = "glow" },
      { rot = 0.12, pivot = { 0, -30 }, eyes = "glare", tongue = true, fx = "gaze" },
      { rot = 0.1, pivot = { 0, -30 }, eyes = "glare", fx = "gaze" },
    },
    win = {
      { dy = -6, arm = "raised", eyes = "closed", tongue = true },
      { arm = "raised", sx = 1.04, sy = 0.96, eyes = "closed", tongue = true },
    },
  },
}

-- ------------------------------------------------------------- fx (fx layer)

local FX = {}
FX["dust-back"] = function(img)
  for _, d in ipairs({ { 9, 59 }, { 6, 57 }, { 4, 59 }, { 7, 60 }, { 5, 58 } }) do plot(img, d[1], d[2], DUST) end
end
FX["dust-front"] = function(img)
  for _, d in ipairs({ { 57, 60 }, { 59, 58 }, { 61, 60 }, { 55, 61 }, { 60, 61 } }) do plot(img, d[1], d[2], DUST) end
end
FX.swoosh = function(img)
  for i = 0, 10 do
    local a = -1.9 + i * 0.12
    plot(img, math.floor(AX + 4 + 26 * math.cos(a) + 0.5), math.floor(AY - 30 + 26 * math.sin(a) + 0.5), WHITE)
  end
end
FX.glow = function(img)
  for _, d in ipairs({ { 6, 20 }, { 58, 22 }, { 4, 40 }, { 60, 42 }, { 10, 8 }, { 54, 6 }, { 32, 2 } }) do
    plot(img, d[1], d[2], GLOW)
    plot(img, d[1] - 1, d[2], GLOW) plot(img, d[1] + 1, d[2], GLOW)
    plot(img, d[1], d[2] - 1, GLOW) plot(img, d[1], d[2] + 1, GLOW)
  end
end
FX.stomp = function(img)
  for x = 2, 61, 3 do plot(img, x, 61, DUST) end
  for _, d in ipairs({ { 3, 58 }, { 6, 56 }, { 58, 58 }, { 61, 56 }, { 9, 59 }, { 55, 59 } }) do plot(img, d[1], d[2], DUST) end
  FX.glow(img)
end
FX.gaze = function(img)
  -- glare beams from eye height toward the opponent
  local y = math.floor(AY - 67 * K + 0.5)
  for x = math.floor(AX + 28 * K), W - 1 do
    if x % 3 ~= 0 then plot(img, x, y - 1, GLOW) plot(img, x, y + 2, GLOW) end
  end
end
FX.sweat = function(img)
  -- drop just above the top-front of the head (Ox: x 52, y 13)
  local x, y = math.floor(AX + 36 * K + 0.5), math.floor(AY - 84 * K + 0.5)
  for _, d in ipairs({ { 0, 1 }, { 0, 2 }, { -1, 3 }, { 0, 3 }, { 1, 3 } }) do plot(img, x + d[1], y + d[2], WHITE) end
  for _, d in ipairs({ { 0, 0 }, { -1, 2 }, { 1, 2 }, { -2, 3 }, { 2, 3 }, { -1, 4 }, { 0, 4 }, { 1, 4 } }) do
    plot(img, x + d[1], y + d[2], OUTLINE)
  end
end

-- ------------------------------------------------------------- draw

local features = FEATURES[id] or fail("no placeholder template for '" .. id .. "' yet")
local build = chibi(features)
local poses = setmetatable(POSES[id] or {}, { __index = DEFAULT_POSES })

local drawn = 0
for _, tag in ipairs(sprite.tags) do
  local list = poses[tag.name] or fail("no poses for tag " .. tag.name)
  for f = tag.fromFrame.frameNumber, tag.toFrame.frameNumber do
    local i = math.min(f - tag.fromFrame.frameNumber + 1, #list)
    local pose = setmetatable(list[i], { __index = STAND })
    local images = {}
    for _, name in ipairs({ "body", "details", "fx" }) do
      images[name] = Image(W, H, ColorMode.INDEXED)
      images[name]:clear(0)
    end
    for _, shape in ipairs(build(pose)) do rasterize(images, pose, shape) end
    if pose.fx then (FX[pose.fx] or fail("unknown fx " .. pose.fx))(images.fx) end
    for name, img in pairs(images) do
      sprite:newCel(layers[name], f, img, Point(0, 0))
    end
    drawn = drawn + 1
  end
end

sprite:saveAs(sprite.filename)
print(string.format("drew %d placeholder frames into %s", drawn, sprite.filename))
