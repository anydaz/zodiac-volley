-- HUD pixel font (tools/aseprite/draw-hud.sh): writes art/hud/font.aseprite.
--
-- Glyphs are 7 px tall caps with a 2 px descender (9 rows), 1 to 5 px wide. The image holds
-- the same layout twice: the top half is the glyph fill (white, the game tints it), the bottom
-- half a 1 px outline around it (TEXT_OUTLINE), so text reads over the sky. Each glyph is a
-- slice named "U+XXXX" (its code point) over its top-half cell, glyph plus outline margin;
-- its outline sits the same rect one half lower.
--
-- Script params: file (output .aseprite), outline (hex colour).

local p = app.params
local file = p.file or error("missing param: file")
local outlineHex = p.outline or "#2b2b4a"

-- Rows top to bottom; "#" = pixel. Missing rows are blank. Row 7 is the baseline + 1
-- (descenders use rows 8 and 9).
local G = {
  A = { " ### ", "#   #", "#   #", "#####", "#   #", "#   #", "#   #" },
  B = { "#### ", "#   #", "#   #", "#### ", "#   #", "#   #", "#### " },
  C = { " ### ", "#   #", "#    ", "#    ", "#    ", "#   #", " ### " },
  D = { "#### ", "#   #", "#   #", "#   #", "#   #", "#   #", "#### " },
  E = { "#####", "#    ", "#    ", "#### ", "#    ", "#    ", "#####" },
  F = { "#####", "#    ", "#    ", "#### ", "#    ", "#    ", "#    " },
  G = { " ### ", "#   #", "#    ", "# ###", "#   #", "#   #", " ####" },
  H = { "#   #", "#   #", "#   #", "#####", "#   #", "#   #", "#   #" },
  I = { "###", " # ", " # ", " # ", " # ", " # ", "###" },
  J = { "  ###", "   # ", "   # ", "   # ", "#  # ", "#  # ", " ##  " },
  K = { "#   #", "#  # ", "# #  ", "##   ", "# #  ", "#  # ", "#   #" },
  L = { "#    ", "#    ", "#    ", "#    ", "#    ", "#    ", "#####" },
  M = { "#   #", "## ##", "# # #", "# # #", "#   #", "#   #", "#   #" },
  N = { "#   #", "##  #", "# # #", "#  ##", "#   #", "#   #", "#   #" },
  O = { " ### ", "#   #", "#   #", "#   #", "#   #", "#   #", " ### " },
  P = { "#### ", "#   #", "#   #", "#### ", "#    ", "#    ", "#    " },
  Q = { " ### ", "#   #", "#   #", "#   #", "# # #", "#  # ", " ## #" },
  R = { "#### ", "#   #", "#   #", "#### ", "# #  ", "#  # ", "#   #" },
  S = { " ####", "#    ", "#    ", " ### ", "    #", "    #", "#### " },
  T = { "#####", "  #  ", "  #  ", "  #  ", "  #  ", "  #  ", "  #  " },
  U = { "#   #", "#   #", "#   #", "#   #", "#   #", "#   #", " ### " },
  V = { "#   #", "#   #", "#   #", "#   #", "#   #", " # # ", "  #  " },
  W = { "#   #", "#   #", "#   #", "# # #", "# # #", "# # #", " # # " },
  X = { "#   #", "#   #", " # # ", "  #  ", " # # ", "#   #", "#   #" },
  Y = { "#   #", "#   #", " # # ", "  #  ", "  #  ", "  #  ", "  #  " },
  Z = { "#####", "    #", "   # ", "  #  ", " #   ", "#    ", "#####" },

  a = { "    ", "    ", " ## ", "   #", " ###", "#  #", " ###" },
  b = { "#   ", "#   ", "### ", "#  #", "#  #", "#  #", "### " },
  c = { "    ", "    ", " ###", "#   ", "#   ", "#   ", " ###" },
  d = { "   #", "   #", " ###", "#  #", "#  #", "#  #", " ###" },
  e = { "    ", "    ", " ## ", "#  #", "####", "#   ", " ###" },
  f = { "  ##", " #  ", "####", " #  ", " #  ", " #  ", " #  " },
  g = { "    ", "    ", " ###", "#  #", "#  #", "#  #", " ###", "   #", " ## " },
  h = { "#   ", "#   ", "### ", "#  #", "#  #", "#  #", "#  #" },
  i = { "#", " ", "#", "#", "#", "#", "#" },
  j = { "  #", "   ", "  #", "  #", "  #", "  #", "  #", "# #", " # " },
  k = { "#   ", "#   ", "#  #", "# # ", "##  ", "# # ", "#  #" },
  l = { "# ", "# ", "# ", "# ", "# ", "# ", " #" },
  m = { "     ", "     ", "## # ", "# # #", "# # #", "# # #", "# # #" },
  n = { "    ", "    ", "### ", "#  #", "#  #", "#  #", "#  #" },
  o = { "    ", "    ", " ## ", "#  #", "#  #", "#  #", " ## " },
  p = { "    ", "    ", "### ", "#  #", "#  #", "#  #", "### ", "#   ", "#   " },
  q = { "    ", "    ", " ###", "#  #", "#  #", "#  #", " ###", "   #", "   #" },
  r = { "   ", "   ", "# #", "## ", "#  ", "#  ", "#  " },
  s = { "    ", "    ", " ###", "#   ", " ## ", "   #", "### " },
  t = { " #  ", " #  ", "####", " #  ", " #  ", " #  ", "  ##" },
  u = { "    ", "    ", "#  #", "#  #", "#  #", "#  #", " ###" },
  v = { "     ", "     ", "#   #", "#   #", "#   #", " # # ", "  #  " },
  w = { "     ", "     ", "#   #", "#   #", "# # #", "# # #", " # # " },
  x = { "     ", "     ", "#   #", " # # ", "  #  ", " # # ", "#   #" },
  y = { "    ", "    ", "#  #", "#  #", "#  #", "#  #", " ###", "   #", " ## " },
  z = { "    ", "    ", "####", "   #", "  # ", " #  ", "####" },

  ["0"] = { " ### ", "#   #", "#   #", "#   #", "#   #", "#   #", " ### " },
  ["1"] = { " # ", "## ", " # ", " # ", " # ", " # ", "###" },
  ["2"] = { " ### ", "#   #", "    #", "   # ", "  #  ", " #   ", "#####" },
  ["3"] = { "#####", "   # ", "  #  ", "   # ", "    #", "#   #", " ### " },
  ["4"] = { "   # ", "  ## ", " # # ", "#  # ", "#####", "   # ", "   # " },
  ["5"] = { "#####", "#    ", "#### ", "    #", "    #", "#   #", " ### " },
  ["6"] = { "  ## ", " #   ", "#    ", "#### ", "#   #", "#   #", " ### " },
  ["7"] = { "#####", "    #", "   # ", "  #  ", " #   ", " #   ", " #   " },
  ["8"] = { " ### ", "#   #", "#   #", " ### ", "#   #", "#   #", " ### " },
  ["9"] = { " ### ", "#   #", "#   #", " ####", "    #", "   # ", " ##  " },

  ["!"] = { "#", "#", "#", "#", "#", " ", "#" },
  ["?"] = { " ### ", "#   #", "    #", "   # ", "  #  ", "     ", "  #  " },
  ["."] = { " ", " ", " ", " ", " ", " ", "#" },
  [","] = { " ", " ", " ", " ", " ", " ", "#", "#" },
  [":"] = { " ", " ", "#", " ", " ", " ", "#" },
  ["'"] = { "#", "#" },
  ["-"] = { "   ", "   ", "   ", "###" },
  ["/"] = { "    #", "   # ", "   # ", "  #  ", " #   ", " #   ", "#    " },
  ["·"] = { " ", " ", " ", "#" },
  ["→"] = { "     ", "  #  ", "   # ", "#####", "   # ", "  #  " },
  ["←"] = { "     ", "  #  ", " #   ", "#####", " #   ", "  #  " },
  ["("] = { " #", "# ", "# ", "# ", "# ", "# ", " #" },
  [")"] = { "# ", " #", " #", " #", " #", " #", "# " },
  ["["] = { "##", "# ", "# ", "# ", "# ", "# ", "##" },
  ["]"] = { "##", " #", " #", " #", " #", " #", "##" },
  ["+"] = { "   ", "   ", " # ", "###", " # " },
  ["="] = { "   ", "   ", "###", "   ", "###" },
  [";"] = { " ", " ", "#", " ", " ", " ", "#", "#" },
  ["\\"] = { "#    ", " #   ", " #   ", "  #  ", "   # ", "   # ", "    #" },
  ["`"] = { "# ", " #" },
  ["_"] = { "    ", "    ", "    ", "    ", "    ", "    ", "    ", "####" },
  ['"'] = { "# #", "# #" },
  ["%"] = { "##  #", "## # ", "   # ", "  #  ", " #   ", " # ##", "#  ##" },
  ["#"] = { " # # ", " # # ", "#####", " # # ", "#####", " # # ", " # # " },
  ["&"] = { " ##  ", "#  # ", "# #  ", " #   ", "# # #", "#  # ", " ## #" },
  ["*"] = { "     ", "# # #", " ### ", "#####", " ### ", "# # #" },
  ["<"] = { "   ", "  #", " # ", "#  ", " # ", "  #" },
  [">"] = { "   ", "#  ", " # ", "  #", " # ", "#  " },
  ["–"] = { "    ", "    ", "    ", "####" },
  ["—"] = { "     ", "     ", "     ", "#####" },
  ["’"] = { " #", " #", "# " },
  ["…"] = { "     ", "     ", "     ", "     ", "     ", "     ", "# # #" },
  ["↑"] = { "  #  ", " ### ", "# # #", "  #  ", "  #  ", "  #  ", "  #  " },
  ["↓"] = { "  #  ", "  #  ", "  #  ", "  #  ", "# # #", " ### ", "  #  " },
  ["▶"] = { "#   ", "##  ", "### ", "####", "### ", "##  ", "#   " },
  ["✓"] = { "     ", "    #", "   # ", "#  # ", " # # ", "  #  " },
  ["×"] = { "     ", "     ", "#   #", " # # ", "  #  ", " # # ", "#   #" },
  [" "] = { "   " },
}

-- Fixed order so the export layout never changes between runs.
local ORDER = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!?.,:'-/"
local chars = {}
for _, c in utf8.codes(ORDER) do chars[#chars + 1] = utf8.char(c) end
for _, c in ipairs({ "·", "→", "←", "(", ")", "[", "]", "+", "=", ";", "\\", "`", "_", '"', "%", "#", "&", "*", "<", ">", "–", "—", "’", "…", "↑", "↓", "▶", "✓", "×", " " }) do chars[#chars + 1] = c end

local ROWS = 9
local CELL_H = ROWS + 2 -- 1 px outline above and below
local PER_ROW = 16

local function widthOf(rows)
  local w = 0
  for _, r in ipairs(rows) do w = math.max(w, #r) end
  return w
end

-- Layout: cells of (glyph width + 2) x CELL_H, packed in rows of PER_ROW glyphs.
local layout, x, y, sheetW = {}, 0, 0, 0
for i, ch in ipairs(chars) do
  local rows = G[ch] or error("no glyph for " .. ch)
  local w = widthOf(rows) + 2
  layout[i] = { ch = ch, rows = rows, x = x, y = y, w = w }
  x = x + w + 1
  sheetW = math.max(sheetW, x)
  if i % PER_ROW == 0 then x, y = 0, y + CELL_H + 1 end
end
local sheetH = y + CELL_H + 1

local s = Sprite(sheetW, sheetH * 2, ColorMode.RGB)
local white = app.pixelColor.rgba(255, 255, 255, 255)
local h = outlineHex:gsub("#", "")
local outline = app.pixelColor.rgba(tonumber(h:sub(1, 2), 16), tonumber(h:sub(3, 4), 16), tonumber(h:sub(5, 6), 16), 255)

local img = Image(sheetW, sheetH * 2, ColorMode.RGB)
for _, g in ipairs(layout) do
  local on = {}
  for ry, row in ipairs(g.rows) do
    for rx = 1, #row do
      if row:sub(rx, rx) == "#" then
        local px, py = g.x + rx, g.y + ry -- +1 outline margin (rx, ry are 1-based)
        on[py * sheetW + px] = true
        img:drawPixel(px, py, white)
      end
    end
  end
  -- 8-neighbour outline around the fill
  for k in pairs(on) do
    local px, py = k % sheetW, k // sheetW
    for dy = -1, 1 do
      for dx = -1, 1 do
        local n = (py + dy) * sheetW + (px + dx)
        if not on[n] then img:drawPixel(px + dx, py + dy + sheetH, outline) end
      end
    end
  end
  local slice = s:newSlice(Rectangle(g.x, g.y, g.w, CELL_H))
  slice.name = string.format("U+%04X", utf8.codepoint(g.ch))
end

s:newCel(s.layers[1], 1, img, Point(0, 0))
s.layers[1].name = "font"
s:saveAs(file)
print(string.format("drew %d glyphs into %s", #layout, file))
