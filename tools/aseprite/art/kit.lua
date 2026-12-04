-- Drawing kit for scripted character art (tools/aseprite/draw-art.lua).
--
-- A character module describes one frame as a list of parts in "rig space": art px,
-- feet at (0, 0), facing right, y down. The kit rasterises the parts back to front,
-- shades each from its surface normal (light from the top-left), outlines the
-- silhouette with the shared outline colour and the seams between parts with the
-- character's dark shade, then adds pixel stamps (faces, markings) and effects.
--
-- Parts:
--   { shape = K.ellipse(cx, cy, rx, ry, rot), ramp = "body", seam = "dark" | "outline" | false }
--   { shape = K.tube({ {x, y, r}, ... }), ramp = "accent" }
--   ramp   palette slot from characters.json (light / base / shade by lighting)
--   colour a single palette index instead of a ramp
--   seam   line where this part covers parts behind it (default "dark"); false = blends in
--   flat   true = no lighting, base colour only (markings)
--
-- Frame transform (per pose): squash sx/sy about the feet, rotate `rot` radians about
-- `pivot` (positive leans forward, i.e. clockwise on screen), then move by dx/dy.

local K = {}

-- ------------------------------------------------------------------ shapes
-- Each shape is a function (x, y) -> inside, nx, ny with (nx, ny) the outward surface
-- direction in rig space (length ~0 at the middle, ~1 at the edge), used for lighting.

function K.ellipse(cx, cy, rx, ry, rot)
  local c, s = math.cos(rot or 0), math.sin(rot or 0)
  local minX, maxX = cx - math.max(rx, ry) - 1, cx + math.max(rx, ry) + 1
  local minY, maxY = cy - math.max(rx, ry) - 1, cy + math.max(rx, ry) + 1
  return {
    bounds = { minX, minY, maxX, maxY },
    test = function(x, y)
      local lx, ly = x - cx, y - cy
      -- into the ellipse's own frame
      local u, v = (lx * c + ly * s) / rx, (-lx * s + ly * c) / ry
      if u * u + v * v > 1 then return false end
      -- back to rig space
      return true, u * c - v * s, u * s + v * c
    end,
  }
end

--- Quadratic Bézier from p0 via control c to p1, as `n` + 1 points {x, y, t}.
function K.bezier(p0, c, p1, n)
  n = n or 12
  local pts = {}
  for i = 0, n do
    local t = i / n
    local a, b, d = (1 - t) * (1 - t), 2 * (1 - t) * t, t * t
    pts[#pts + 1] = { a * p0[1] + b * c[1] + d * p1[1], a * p0[2] + b * c[2] + d * p1[2], t }
  end
  return pts
end

--- A thick line through points { x, y, r }: radius interpolated along each segment.
function K.tube(pts)
  local minX, minY, maxX, maxY = math.huge, math.huge, -math.huge, -math.huge
  for _, p in ipairs(pts) do
    minX, maxX = math.min(minX, p[1] - p[3] - 1), math.max(maxX, p[1] + p[3] + 1)
    minY, maxY = math.min(minY, p[2] - p[3] - 1), math.max(maxY, p[2] + p[3] + 1)
  end
  return {
    bounds = { minX, minY, maxX, maxY },
    test = function(x, y)
      local best, bnx, bny = math.huge, 0, 0
      for i = 1, #pts - 1 do
        local a, b = pts[i], pts[i + 1]
        local ex, ey = b[1] - a[1], b[2] - a[2]
        local len2 = ex * ex + ey * ey
        local t = 0
        if len2 > 0 then t = math.max(0, math.min(1, ((x - a[1]) * ex + (y - a[2]) * ey) / len2)) end
        local qx, qy = x - (a[1] + ex * t), y - (a[2] + ey * t)
        local r = a[3] + (b[3] - a[3]) * t
        local d = math.sqrt(qx * qx + qy * qy) / r
        if d < best then best, bnx, bny = d, qx / r, qy / r end
      end
      if best > 1 then return false end
      return true, bnx, bny
    end,
  }
end

--- Tube along a Bézier with radius going from r0 to r1.
function K.curve(p0, c, p1, r0, r1, n)
  local pts = K.bezier(p0, c, p1, n)
  for _, p in ipairs(pts) do p[3] = r0 + (r1 - r0) * p[3] end
  return K.tube(pts)
end

-- ------------------------------------------------------------------ frame

--- New frame for one pose. `pal` = { ramps = { slot = {light, base, shade} }, outline, ... }.
function K.frame(W, H, AX, AY, pose, pal)
  local sx, sy = pose.sx or 1, pose.sy or 1
  local rot = pose.rot or 0
  local px, py = pose.pivot and pose.pivot[1] or 0, pose.pivot and pose.pivot[2] or 0
  local dx, dy = pose.dx or 0, pose.dy or 0
  local c, s = math.cos(rot), math.sin(rot)

  local F = { parts = {}, stamps = {}, fx = {}, W = W, H = H }

  -- rig -> screen (pixel coordinates, not rounded)
  function F.toScreen(x, y)
    x, y = x * sx, y * sy
    x, y = x - px, y - py
    x, y = x * c - y * s, x * s + y * c
    return AX + x + px + dx, AY + y + py + dy
  end
  -- screen pixel centre -> rig
  local function toRig(X, Y)
    local x, y = X + 0.5 - AX - dx - px, Y + 0.5 - AY - dy - py
    x, y = x * c + y * s, -x * s + y * c
    return (x + px) / sx, (y + py) / sy
  end
  -- rig normal -> screen normal (rotation only)
  local function rotN(nx, ny) return nx * c - ny * s, nx * s + ny * c end

  function F.add(part) F.parts[#F.parts + 1] = part return part end

  --- Pixel pattern at a rig point: rows of characters, `map` char -> palette index
  --- (" " and "." are transparent). The point is the pattern's top-left unless
  --- `centre` is true. `layer` = "details" (default) or "fx".
  function F.stamp(x, y, rows, map, layer, centre)
    F.stamps[#F.stamps + 1] = { x = x, y = y, rows = rows, map = map, layer = layer or "details", centre = centre }
  end

  --- Screen-space effect: fn(plot) where plot(X, Y, index) draws on the fx layer.
  function F.effect(fn) F.fx[#F.fx + 1] = fn end

  -- Light from the top-left and in front: parts shade as rounded forms (a lit cap at
  -- the top-left, a shaded crescent at the bottom-right).
  local L = { -0.45, -0.6, 0.66 }

  function F.render(images)
    local owner, nxs, nys = {}, {}, {}
    -- Rasterise back to front: later parts cover earlier ones.
    for i, part in ipairs(F.parts) do
      local b = part.shape.bounds
      -- screen bounding box of the rig bounds' corners
      local x0, y0, x1, y1 = math.huge, math.huge, -math.huge, -math.huge
      for _, q in ipairs({ { b[1], b[2] }, { b[3], b[2] }, { b[1], b[4] }, { b[3], b[4] } }) do
        local X, Y = F.toScreen(q[1], q[2])
        x0, x1 = math.min(x0, X), math.max(x1, X)
        y0, y1 = math.min(y0, Y), math.max(y1, Y)
      end
      for Y = math.max(0, math.floor(y0) - 1), math.min(H - 1, math.ceil(y1) + 1) do
        for X = math.max(0, math.floor(x0) - 1), math.min(W - 1, math.ceil(x1) + 1) do
          local inside, nx, ny = part.shape.test(toRig(X, Y))
          if inside then
            local k = Y * W + X
            owner[k] = i
            nxs[k], nys[k] = rotN(nx, ny)
          end
        end
      end
    end

    local img = images.body
    for k, i in pairs(owner) do
      local X, Y = k % W, k // W
      local part = F.parts[i]
      local colour
      -- silhouette: any 4-neighbour empty (or the frame edge)
      local isEdge = X == 0 or Y == 0 or X == W - 1 or Y == H - 1
      local isSeam = false
      for _, n in ipairs({ k - 1, k + 1, k - W, k + W }) do
        local j = owner[n]
        if j == nil then isEdge = true
        elseif j < i and (part.group == nil or F.parts[j].group ~= part.group) then
          isSeam = true
        end
      end
      if isEdge and part.outline ~= false then
        colour = pal.outline
      elseif isSeam and part.seam ~= false then
        colour = (part.seam == "outline") and pal.outline or (part.seamColour or pal.ramps.dark[3])
      elseif part.colour then
        colour = part.colour
      else
        local r = pal.ramps[part.ramp] or error("unknown ramp " .. tostring(part.ramp))
        if part.flat then
          colour = r[2]
        else
          local nx, ny = nxs[k], nys[k]
          local nz = math.sqrt(math.max(0, 1 - nx * nx - ny * ny))
          local d = nx * L[1] + ny * L[2] + nz * L[3]
          colour = (d > (part.lightAt or 0.9) and r[1]) or (d < (part.shadeAt or 0.2) and r[3]) or r[2]
        end
      end
      img:drawPixel(X, Y, colour)
    end

    for _, st in ipairs(F.stamps) do
      local X, Y = F.toScreen(st.x, st.y)
      X, Y = math.floor(X + 0.5), math.floor(Y + 0.5)
      if st.centre then
        X = X - (#st.rows[1] // 2)
        Y = Y - (#st.rows // 2)
      end
      local target = images[st.layer]
      for ry, row in ipairs(st.rows) do
        for rx = 1, #row do
          local ch = row:sub(rx, rx)
          if ch ~= " " and ch ~= "." then
            local col = st.map[ch] or error("stamp: no colour for '" .. ch .. "'")
            local x, y = X + rx - 1, Y + ry - 1
            if x >= 0 and x < W and y >= 0 and y < H then target:drawPixel(x, y, col) end
          end
        end
      end
    end

    local function plot(x, y, col)
      x, y = math.floor(x + 0.5), math.floor(y + 0.5)
      if x >= 0 and x < W and y >= 0 and y < H then images.fx:drawPixel(x, y, col) end
    end
    for _, fn in ipairs(F.fx) do fn(plot, F.toScreen) end
  end

  return F
end

return K
