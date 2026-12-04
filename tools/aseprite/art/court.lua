-- Beach court art (tools/aseprite/draw-court.sh): writes art/court/*.aseprite.
--
-- Same 2x scale as the characters: 1 art px = 2 world px, so the 800x500 world is
-- 400x250 art px. Pieces, each its own file:
--   backdrop  400x250  sky, sun, hills, sea and sand (static)
--   clouds    48x20    3 frames: big, medium, small cloud (they drift in the game)
--   foam      32x3     one tileable wave line (scrolled in rows over the sea)
--   net       9x80     the pole, anchored at its bottom centre on the sand (it slides)
--   ball      22x22    12 frames: the jade-and-gold ball spun in 30 degree steps
--   shadow    44x10    21 frames: ground shadows 4 to 44 art px wide
-- Layout matches the old vector court (court-view.ts): sea from y 186, sand from y 220.
--
-- Script params: dir (output folder for the .aseprite files).

local dir = app.params.dir or error("missing param: dir")

-- ------------------------------------------------------------------ palette
local HEX = {
  sky = { "#4fb3f6", "#6cc2f8", "#8bd0fa", "#a6dcfc", "#bfe8ff" },
  halo = "#d9f1fb",
  sun = "#fff7c2",
  sunShade = "#ffe9a0",
  farHill = "#a9d69a",
  farHillShade = "#97c98a",
  hill = "#7fbf6a",
  hillLight = "#9ad283",
  hillShade = "#6aa95a",
  bush = "#5f9c50",
  horizon = "#8fd3f5",
  sea = { "#3a9bdc", "#4aaae2", "#5bb7e9", "#6cc4f0" },
  foam = "#e8f7ff",
  white = "#ffffff",
  cloudShade = "#dcefff",
  cloudEdge = "#c4e3f7",
  sand = "#f3d58c",
  sandLight = "#f8e2a4",
  sandShade = "#eacb7f",
  sandEdge = "#e4c070",
  shadow = "#5a3c14",
  shadowRim = "#8a6a3a",
  speckDark = "#dcb86e",
  speckDeep = "#c79f58",
  speckLight = "#fbe7b0",
  netRed = "#e8463c",
  netRedShade = "#c93a31",
  netWhiteShade = "#e6e6e6",
  netOutline = "#7a4a20",
  netBall = "#ffd23f",
  ballCream = "#fbf6e6",
  ballCreamShade = "#e6dcc0",
  ballJade = "#2fa37a",
  ballJadeShade = "#23805f",
  ballGold = "#e8b13a",
  ballGoldShade = "#c48f24",
  ink = "#2b2b4a",
  netBallLight = "#fff2a8",
}

local function rgba(hex)
  local h = hex:gsub("#", "")
  return app.pixelColor.rgba(tonumber(h:sub(1, 2), 16), tonumber(h:sub(3, 4), 16), tonumber(h:sub(5, 6), 16), 255)
end
local C = {}
for k, v in pairs(HEX) do
  if type(v) == "table" then
    C[k] = {}
    for i, h in ipairs(v) do C[k][i] = rgba(h) end
  else
    C[k] = rgba(v)
  end
end

-- 4x4 Bayer matrix, 0..15
local BAYER = { { 0, 8, 2, 10 }, { 12, 4, 14, 6 }, { 3, 11, 1, 9 }, { 15, 7, 13, 5 } }
local function bayer(x, y) return BAYER[y % 4 + 1][x % 4 + 1] / 16 end

-- Deterministic pseudo-random numbers (the art must not change between runs).
local seed = 12345
local function rand()
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
end

local function newFile(w, h, frames)
  local s = Sprite(w, h, ColorMode.RGB)
  for _ = 2, frames or 1 do s:newEmptyFrame() end
  return s
end

local function save(s, name)
  s:saveAs(dir .. "/" .. name .. ".aseprite")
  s:close()
end

--- Top edge of a chain of quadratic Béziers: returns a table x -> y (art px).
local function ridge(w, startY, segments)
  local top = {}
  for x = 0, w - 1 do top[x] = math.huge end
  local x0, y0 = 0, startY
  for _, seg in ipairs(segments) do
    local cx, cy, x1, y1 = seg[1], seg[2], seg[3], seg[4]
    for i = 0, 400 do
      local t = i / 400
      local a, b, d = (1 - t) * (1 - t), 2 * (1 - t) * t, t * t
      local x = math.floor(a * x0 + b * cx + d * x1 + 0.5)
      local y = a * y0 + b * cy + d * y1
      if x >= 0 and x < w then top[x] = math.min(top[x], math.floor(y + 0.5)) end
    end
    x0, y0 = x1, y1
  end
  return top
end

-- ------------------------------------------------------------------ backdrop
do
  local W, H = 400, 250
  local SEA_TOP, GROUND = 186, 220
  local s = newFile(W, H)
  local img = Image(W, H, ColorMode.RGB)

  -- sky: five bands, ordered dither only near each boundary
  for y = 0, GROUND - 1 do
    local t = y / GROUND * (#C.sky - 1)
    local i = math.floor(t)
    local frac = t - i
    for x = 0, W - 1 do
      local c = C.sky[i + 1]
      if frac > 0.55 and C.sky[i + 2] and (frac - 0.55) / 0.45 > bayer(x, y) then c = C.sky[i + 2] end
      img:drawPixel(x, y, c)
    end
  end

  -- sun with a dithered halo
  local sx, sy = 345, 35
  for y = sy - 24, sy + 24 do
    for x = sx - 24, sx + 24 do
      local d = math.sqrt((x - sx) ^ 2 + (y - sy) ^ 2)
      if d <= 16 then
        local shade = (x - sx) + (y - sy) > 14
        img:drawPixel(x, y, shade and C.sunShade or C.sun)
      elseif d <= 18 or (d <= 21 and bayer(x, y) < 0.5) then
        img:drawPixel(x, y, C.halo)
      end
    end
  end

  -- far hills (paler), then the near hills from the prototype's curve
  local far = ridge(W, 150, { { 90, 105, 170, 140 }, { 250, 100, 330, 135 }, { 370, 115, 400, 125 } })
  for x = 0, W - 1 do
    for y = far[x], SEA_TOP - 1 do
      local c = C.farHill
      if y == far[x] then c = C.farHillShade end
      img:drawPixel(x, y, c)
    end
  end
  local near = ridge(W, 180, { { 60, 125, 125, 165 }, { 180, 115, 260, 160 }, { 325, 120, 400, 165 } })
  for x = 0, W - 1 do
    for y = near[x], SEA_TOP - 1 do
      local depth = y - near[x]
      local c = C.hill
      if depth <= 1 then c = C.hillLight
      elseif depth > 14 and bayer(x, y) < math.min(0.5, (depth - 14) / 24) then c = C.hillShade end
      img:drawPixel(x, y, c)
    end
  end
  -- bushes along the near ridge
  for x = 6, W - 8, 23 do
    local bx = x + math.floor(rand() * 9)
    if bx < W - 4 then
      local by = near[bx] + 4 + math.floor(rand() * 6)
      if by < SEA_TOP - 4 then
        for _, d in ipairs({ { 1, 0 }, { 2, 0 }, { 0, 1 }, { 1, 1 }, { 2, 1 }, { 3, 1 }, { 1, 2 }, { 2, 2 } }) do
          img:drawPixel(bx + d[1], by + d[2], C.bush)
        end
      end
    end
  end

  -- sea: horizon line and four bands
  local bands = { { SEA_TOP + 1, 196 }, { 197, 206 }, { 207, 213 }, { 214, GROUND - 1 } }
  for x = 0, W - 1 do img:drawPixel(x, SEA_TOP, C.horizon) end
  for i, b in ipairs(bands) do
    for y = b[1], b[2] do
      for x = 0, W - 1 do img:drawPixel(x, y, C.sea[i]) end
    end
  end
  -- glints
  for _ = 1, 18 do
    local gx, gy = math.floor(rand() * (W - 3)), SEA_TOP + 3 + math.floor(rand() * 28)
    img:drawPixel(gx, gy, C.foam)
    img:drawPixel(gx + 1, gy, C.foam)
  end

  -- sand: a darker lip under the sea, a sunlit band, a darker foreground, then wind ripples
  -- and speckles
  local DRY_LIGHT, SHADE_FROM = GROUND + 6, GROUND + 20
  for y = GROUND, H - 1 do
    for x = 0, W - 1 do
      local c = C.sand
      if y <= GROUND + 1 then c = C.sandEdge
      elseif y >= DRY_LIGHT and y < DRY_LIGHT + 7 then
        -- dithered at both edges
        local edge = math.min(y - DRY_LIGHT, DRY_LIGHT + 6 - y)
        if edge >= 1 or bayer(x, y) < 0.5 then c = C.sandLight end
      elseif y >= SHADE_FROM then
        if bayer(x, y) < math.min(0.5, (y - SHADE_FROM + 1) / 10) then c = C.sandShade end
      end
      img:drawPixel(x, y, c)
    end
  end
  -- wind ripples: shallow arcs, lit on top and shaded underneath
  for _ = 1, 30 do
    local rx = math.floor(rand() * (W - 8))
    local ry = GROUND + 5 + math.floor(rand() * (H - GROUND - 7))
    local len = 4 + math.floor(rand() * 4)
    for i = 0, len - 1 do
      local lift = (i > 0 and i < len - 1) and 1 or 0
      img:drawPixel(rx + i, ry - lift, C.sandLight)
      img:drawPixel(rx + i, ry - lift + 1, C.speckDark)
    end
  end
  for _ = 1, 280 do
    local x, y = math.floor(rand() * W), GROUND + 3 + math.floor(rand() * (H - GROUND - 3))
    local r = rand()
    img:drawPixel(x, y, (r < 0.65 and C.speckDark) or (r < 0.85 and C.speckDeep) or C.speckLight)
  end

  s:newCel(s.layers[1], 1, img, Point(0, 0))
  s.layers[1].name = "backdrop"
  save(s, "backdrop")
end

-- ------------------------------------------------------------------ clouds
do
  local W, H = 48, 20
  local s = newFile(W, H, 3)
  -- puffs { x, y, r } per variant, bottoms flattened at `base`
  local variants = {
    { base = 17, puffs = { { 11, 12, 7 }, { 21, 8, 9 }, { 33, 10, 8 }, { 40, 13, 5 }, { 24, 13, 7 } } },
    { base = 16, puffs = { { 14, 12, 6 }, { 22, 9, 7 }, { 31, 11, 6 }, { 24, 13, 5 } } },
    { base = 15, puffs = { { 18, 12, 4 }, { 24, 10, 5 }, { 30, 12, 4 } } },
  }
  for f, v in ipairs(variants) do
    local img = Image(W, H, ColorMode.RGB)
    local inside = {}
    for y = 0, H - 1 do
      for x = 0, W - 1 do
        if y <= v.base then
          for _, p in ipairs(v.puffs) do
            if (x - p[1]) ^ 2 + (y - p[2]) ^ 2 <= p[3] * p[3] then inside[y * W + x] = true end
          end
        end
      end
    end
    for k in pairs(inside) do
      local x, y = k % W, k // W
      local c = C.white
      if y >= v.base - 2 then c = C.cloudShade end
      -- soft blue edge underneath and on the right
      if not inside[k + W] or (not inside[k + 1] and y > v.base - 6) then c = C.cloudEdge end
      img:drawPixel(x, y, c)
    end
    s:newCel(s.layers[1], f, img, Point(0, 0))
  end
  s.layers[1].name = "clouds"
  local tag = s:newTag(1, 3)
  tag.name = "clouds"
  save(s, "clouds")
end

-- ------------------------------------------------------------------ foam
do
  local W, H = 32, 3
  local s = newFile(W, H)
  local img = Image(W, H, ColorMode.RGB)
  for x = 0, W - 1 do
    local y = 1 + math.floor(math.sin(x / W * 2 * math.pi) + 0.5)
    -- a gap in each period so the line reads as separate crests
    if x % 16 ~= 15 then img:drawPixel(x, y, C.foam) end
  end
  s:newCel(s.layers[1], 1, img, Point(0, 0))
  s.layers[1].name = "foam"
  save(s, "foam")
end

-- ------------------------------------------------------------------ net
do
  local W, H = 9, 80
  local s = newFile(W, H)
  local img = Image(W, H, ColorMode.RGB)
  local top = H - 75 -- 75 art px of pole above the sand (net top y 290 world)
  for y = top, H - 1 do
    img:drawPixel(2, y, C.netOutline)
    img:drawPixel(6, y, C.netOutline)
    local stripe = (y - top - 4) % 11 < 5 and y - top >= 4
    for x = 3, 5 do
      local c = stripe and C.netRed or C.white
      if x == 5 then c = stripe and C.netRedShade or C.netWhiteShade end
      img:drawPixel(x, y, c)
    end
  end
  -- ball on top: centre (4, top), radius 4
  for y = top - 5, top + 5 do
    for x = 0, W - 1 do
      local d = math.sqrt((x - 4) ^ 2 + (y - top) ^ 2)
      if y >= 0 and d <= 4.2 then
        local c = d > 3.2 and C.netOutline or C.netBall
        if x == 3 and y == top - 2 then c = C.netBallLight end
        img:drawPixel(x, y, c)
      end
    end
  end
  s:newCel(s.layers[1], 1, img, Point(0, 0))
  s.layers[1].name = "net"
  save(s, "net")
end

-- ------------------------------------------------------------------ ball
-- 40 world px across = 20 art px, centred on the middle of a 22x22 frame. The seam turns with
-- the spin; the outline, shading and highlight stay put (the light doesn't move).
do
  local W, FRAMES, R = 22, 12, 10
  local c = W / 2
  local s = newFile(W, W, FRAMES)
  for f = 1, FRAMES do
    local angle = (f - 1) / FRAMES * 2 * math.pi
    local cos, sin = math.cos(angle), math.sin(angle)
    local img = Image(W, W, ColorMode.RGB)
    for y = 0, W - 1 do
      for x = 0, W - 1 do
        local dx, dy = x + 0.5 - c, y + 0.5 - c
        local d = math.sqrt(dx * dx + dy * dy)
        if d <= R then
          -- into the ball's own frame: jade half left, gold half right, a cream band between
          local u, v = dx * cos + dy * sin, -dx * sin + dy * cos
          local hw = R * 0.55
          local isJade = ((u + hw) / hw) ^ 2 + (v / R) ^ 2 <= 1
          local isGold = ((u - hw) / hw) ^ 2 + (v / R) ^ 2 <= 1
          local shaded = d > R * 0.6 and (dx * 0.6 + dy * 0.8) / d > 0.35
          local col
          if isJade then col = shaded and C.ballJadeShade or C.ballJade
          elseif isGold then col = shaded and C.ballGoldShade or C.ballGold
          else col = shaded and C.ballCreamShade or C.ballCream end
          if d > R - 1.1 then col = C.ink end
          img:drawPixel(x, y, col)
        end
      end
    end
    -- highlight, top left
    for _, p in ipairs({ { -5, -6 }, { -4, -6 }, { -6, -5 }, { -5, -5 }, { -6, -4 } }) do
      img:drawPixel(c + p[1], c + p[2], C.white)
    end
    s:newCel(s.layers[1], f, img, Point(0, 0))
  end
  s.layers[1].name = "ball"
  local tag = s:newTag(1, FRAMES)
  tag.name = "spin"
  save(s, "ball")
end

-- ------------------------------------------------------------------ shadow
-- One flat ellipse per even width, 4 to 44 art px (frame i is 2 + 2i wide), about 0.22 as tall,
-- centred in a 44x10 frame. The game picks the frame by size and height and draws it
-- see-through; a paler 1 px rim softens the edge on the bigger ones.
do
  local W, H, MIN, MAX = 44, 10, 4, 44
  local frames = (MAX - MIN) // 2 + 1
  local s = newFile(W, H, frames)
  for f = 1, frames do
    local w = MIN + (f - 1) * 2
    local h = math.max(2, 2 * math.floor(w * 0.22 / 2 + 0.5))
    local a, b = w / 2, h / 2
    local function inside(x, y)
      local dx, dy = (x + 0.5 - W / 2) / a, (y + 0.5 - H / 2) / b
      return dx * dx + dy * dy <= 1
    end
    local img = Image(W, H, ColorMode.RGB)
    for y = 0, H - 1 do
      for x = 0, W - 1 do
        if inside(x, y) then
          local rim = not (inside(x - 1, y) and inside(x + 1, y) and inside(x, y - 1) and inside(x, y + 1))
          -- small shadows stay one colour
          img:drawPixel(x, y, (rim and w >= 12) and C.shadowRim or C.shadow)
        end
      end
    end
    s:newCel(s.layers[1], f, img, Point(0, 0))
  end
  s.layers[1].name = "shadow"
  local tag = s:newTag(1, frames)
  tag.name = "sizes"
  save(s, "shadow")
end

print("drew court art into " .. dir)
