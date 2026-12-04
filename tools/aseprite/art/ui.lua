-- Menu frames (tools/aseprite/draw-ui.sh): writes art/ui/<name>.aseprite.
--
-- Each file is one 9-slice image for CSS `border-image`: corners of CORNER art px, a 1 px
-- middle that the browser stretches. The menus draw them at 2x (1 art px = 2 stage px), like
-- the court. Frames are built from rounded-rect layers, outside in; `clear` cuts a hole.
-- theme.css names each one with its slice size: keep the two in step.
--
-- Script params: dir (output folder for the .aseprite files).

local dir = app.params.dir or error("missing param: dir")

local function rgba(hex, alpha)
  local h = hex:gsub("#", "")
  return app.pixelColor.rgba(tonumber(h:sub(1, 2), 16), tonumber(h:sub(3, 4), 16), tonumber(h:sub(5, 6), 16), alpha or 255)
end

local INK = "#2b2b4a"
local GOLD = "#ffe14d"
local P1 = "#2f6fe0"
local P2 = "#d62f3c"

--- True when the middle of pixel (x, y) is inside the rect inset by `inset`
--- ({left, top, right, bottom}) with corner radius r.
local function inside(x, y, size, inset, r)
  local x0, y0 = inset[1], inset[2]
  local x1, y1 = size - inset[3], size - inset[4]
  local px, py = x + 0.5, y + 0.5
  if px < x0 or px > x1 or py < y0 or py > y1 then return false end
  local cx = math.max(x0 + r, math.min(px, x1 - r))
  local cy = math.max(y0 + r, math.min(py, y1 - r))
  return (px - cx) ^ 2 + (py - cy) ^ 2 <= r * r + 0.3
end

--- One frame: `corner` art px corners, layers { inset = n or {l,t,r,b}, r = radius, color, clear }.
local function frame(name, corner, layers)
  local size = corner * 2 + 1
  local s = Sprite(size, size, ColorMode.RGB)
  local img = Image(size, size, ColorMode.RGB)
  for _, layer in ipairs(layers) do
    local inset = layer.inset or 0
    if type(inset) == "number" then inset = { inset, inset, inset, inset } end
    for y = 0, size - 1 do
      for x = 0, size - 1 do
        if inside(x, y, size, inset, layer.r) then
          img:drawPixel(x, y, layer.clear and app.pixelColor.rgba(0, 0, 0, 0) or layer.color)
        end
      end
    end
  end
  s:newCel(s.layers[1], 1, img, Point(0, 0))
  s.layers[1].name = name
  s:saveAs(dir .. "/" .. name .. ".aseprite")
  s:close()
end

-- Character card: ink outline, white face, a shaded bottom lip.
frame("card", 6, {
  { inset = 0, r = 5, color = rgba(INK) },
  { inset = 1, r = 4, color = rgba("#c9c9d9") },
  { inset = { 1, 1, 1, 3 }, r = 4, color = rgba("#fbfbfd") },
})

-- Selection rings around a card: P1 sits on the card edge, P2 just outside it.
for _, ring in ipairs({
  { "ring-p1", P1, 2 },
  { "ring-p1-locked", P1, 3 },
  { "ring-p2", P2, 2 },
  { "ring-p2-locked", P2, 3 },
}) do
  local t = ring[3]
  frame(ring[1], 5 + t, {
    { inset = 0, r = 5 + t, color = rgba(ring[2]) },
    { inset = t, r = 5, clear = true },
  })
end

-- Player badges on top of the cards.
frame("badge-p1", 3, { { inset = 0, r = 3, color = rgba(INK) }, { inset = 1, r = 2, color = rgba(P1) } })
frame("badge-p2", 3, { { inset = 0, r = 3, color = rgba(INK) }, { inset = 1, r = 2, color = rgba(P2) } })

-- Big dark panel (settings) and the small one (mute badge).
frame("panel", 5, {
  { inset = 0, r = 4, color = rgba(INK) },
  { inset = 1, r = 3, color = rgba("#4a4a72", 235) },
  { inset = 2, r = 2, color = rgba("#1e203a", 235) },
})

-- The focused menu item, and with the keyboard focus ring.
frame("menu-item", 6, {
  { inset = 0, r = 6, color = rgba(INK, 220) },
  { inset = 1, r = 5, color = rgba("#3d3d66", 200) },
})
frame("menu-item-focus", 6, {
  { inset = 0, r = 6, color = rgba(INK) },
  { inset = 1, r = 5, color = rgba(GOLD) },
  { inset = 2, r = 4, color = rgba("#3d3d66", 220) },
})

-- Settings key buttons: idle, hover, waiting for a key.
frame("key", 3, { { inset = 0, r = 2, color = rgba("#ffffff", 90) }, { inset = 1, r = 1, color = rgba("#ffffff", 26) } })
frame("key-hover", 3, { { inset = 0, r = 2, color = rgba("#ffffff", 140) }, { inset = 1, r = 1, color = rgba("#ffffff", 52) } })
frame("key-waiting", 3, { { inset = 0, r = 2, color = rgba(GOLD) }, { inset = 1, r = 1, color = rgba("#ffffff", 26) } })

-- ------------------------------------------------------------------ plain images
-- Not 9-slices: drawn whole, at a fixed size (2x in the menus).

--- A w x h image from a function (x, y) -> colour or nil.
local function picture(name, w, h, colorAt)
  local s = Sprite(w, h, ColorMode.RGB)
  local img = Image(w, h, ColorMode.RGB)
  for y = 0, h - 1 do
    for x = 0, w - 1 do
      local c = colorAt(x, y)
      if c then img:drawPixel(x, y, c) end
    end
  end
  s:newCel(s.layers[1], 1, img, Point(0, 0))
  s.layers[1].name = name
  s:saveAs(dir .. "/" .. name .. ".aseprite")
  s:close()
end

--- Rows of characters to an image: each character maps to a colour in `key`.
local function rows(name, lines, key)
  picture(name, #lines[1], #lines, function(x, y)
    local ch = lines[y + 1]:sub(x + 1, x + 1)
    return key[ch]
  end)
end

local BOX_KEY = {
  o = rgba(INK),
  w = rgba("#fbfbfd"),
  s = rgba("#c9c9d9"),
  g = rgba(GOLD),
  l = rgba("#fff2a8"),
  d = rgba("#c9a420"),
}

-- Checkbox: off, and on with an ink tick on gold.
rows("checkbox", {
  " oooooooo ",
  "owwwwwwwwo",
  "owwwwwwwwo",
  "owwwwwwwwo",
  "owwwwwwwwo",
  "owwwwwwwwo",
  "owwwwwwwwo",
  "osssssssso",
  "osssssssso",
  " oooooooo ",
}, BOX_KEY)
rows("checkbox-on", {
  " oooooooo ",
  "ollllllllo",
  "oggggggogo",
  "ogggggoogo",
  "ogoggoogdo",
  "ogooooggdo",
  "oggooggddo",
  "oddddddddo",
  "oddddddddo",
  " oooooooo ",
}, BOX_KEY)

-- Slider thumb (6 x 10) and the track's frame (a 9-slice, filled by CSS behind it).
rows("slider-thumb", {
  " oooo ",
  "olllgo",
  "olgggo",
  "olgggo",
  "olgggo",
  "olgggo",
  "olgggo",
  "ogdddo",
  "oddddo",
  " oooo ",
}, BOX_KEY)
frame("slider-track", 2, { { inset = 0, r = 1, color = rgba(INK) }, { inset = 1, r = 0, clear = true } })

print("drew menu frames into " .. dir)
