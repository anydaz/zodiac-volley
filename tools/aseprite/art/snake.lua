-- Snake: scripted final art (tools/aseprite/draw-art.sh snake).
-- A coiled serpent: two loops of body it sits on, a curving neck with a yellow belly
-- strip, a big round head with slit eyes and a forked tongue, banded back. No limbs: it
-- strikes the ball with its head. Size 3: the body fills the 40 px hitbox.
--
-- Rig space: art px, feet (bottom of the coil) at (0, 0), facing right, y down.
-- Pose fields (all optional):
--   coil      { bottom dx, top dx, top dy } loop offsets (slither, squash)
--   head      { x, y } head centre; headRot tilts it
--   neck      { x, y } neck control point (bends the neck)
--   tail      { x, y } tail tip; tailCtrl { x, y } its bend
--   eyes      open | closed | happy | sad | fierce | glare
--   mouth     nil | open | smile | frown
--   tongue    true = forked tongue out
--   fx        list of effect names (see FX)
--   sx sy rot pivot dx dy  whole-frame transform (kit.lua)

return function(K)
  local M = {}

  local function sparkle(plot, x, y, col)
    plot(x, y, col) plot(x - 1, y, col) plot(x + 1, y, col) plot(x, y - 1, col) plot(x, y + 1, col)
  end

  -- ---------------------------------------------------------------- effects
  local FX = {}
  FX["dust-back"] = function(F, pal)
    F.effect(function(plot, S)
      local x, y = S(-16, 0)
      for _, d in ipairs({ { 0, -1 }, { -2, -2 }, { -4, 0 }, { -3, -3 }, { -6, -1 } }) do plot(x + d[1], y + d[2], pal.dust) end
    end)
  end
  FX["dust-front"] = function(F, pal)
    F.effect(function(plot)
      for _, d in ipairs({ { 55, 60 }, { 58, 58 }, { 60, 60 }, { 62, 57 }, { 57, 61 }, { 61, 59 } }) do plot(d[1], d[2], pal.dust) end
    end)
  end
  FX.swoosh = function(F, pal)
    F.effect(function(plot, S)
      for i = 0, 13 do
        local a = -2.3 + i * 0.13
        local x, y = S(4 + 21 * math.cos(a), -30 + 21 * math.sin(a))
        plot(x, y, pal.white)
        if i % 2 == 0 and i > 2 then plot(x - 1, y + 1, pal.white) end
      end
    end)
  end
  FX["swoosh-fade"] = function(F, pal)
    F.effect(function(plot, S)
      for i = 6, 13, 2 do
        local a = -2.3 + i * 0.13
        local x, y = S(4 + 21 * math.cos(a), -30 + 21 * math.sin(a))
        plot(x, y, pal.white)
      end
    end)
  end
  FX.glow = function(F, pal)
    F.effect(function(plot)
      for _, d in ipairs({ { 8, 16 }, { 57, 14 }, { 5, 36 }, { 60, 34 }, { 16, 6 }, { 48, 5 } }) do sparkle(plot, d[1], d[2], pal.glow) end
    end)
  end
  -- Stone Gaze: twin beams from the eyes toward the opponent
  FX.gaze = function(F, pal, P)
    F.effect(function(plot, S)
      local hx, hy = P.head[1], P.head[2]
      local x0, y0 = S(hx + 6, hy - 2)
      for x = math.floor(x0), 63 do
        if (x - math.floor(x0)) % 4 ~= 3 then
          plot(x, y0 - 1, pal.glow)
          plot(x, y0 + 2, pal.glow)
        end
      end
      plot(x0 + 1, y0 + 0.5, pal.white)
    end)
  end
  FX.sweat = function(F, pal, P)
    F.stamp(P.head[1] - 11, P.head[2] - 11, { ".X.", "XWX", "XWX", ".X." }, { X = pal.outline, W = pal.white }, "fx")
  end
  FX.stars = function(F, pal)
    F.effect(function(plot)
      sparkle(plot, 10, 10, pal.glow)
      sparkle(plot, 54, 12, pal.glow)
    end)
  end

  -- ---------------------------------------------------------------- face stamps
  local EYES = {
    open = { ".XXX.", "XGXWX", "XGXGX", "XGXGX", ".XXX." },
    fierce = { ".XXX.", "XGXWX", "XGXGX", "XGXGX", ".XXX." },
    glare = { ".XXX.", "XWWGX", "XGGGX", "XGGGX", ".XXX." },
    closed = { ".....", ".....", ".....", "XXXXX" },
    happy = { ".....", ".....", ".XXX.", "X...X" },
    sad = { ".....", ".....", "XXXXX", "XGXGX", ".XXX." },
  }
  local MOUTHS = {
    open = { "XXXXXX", "XRRRRX", ".XXXX." },
    smile = { "X.....", ".XXXXX" },
    frown = { ".XXXXX", "X....." },
  }

  function M.draw(F, P, pal)
    local r = pal.ramps
    local coil = P.coil or { 0, 0, 0 }
    local hx, hy = P.head[1], P.head[2]
    local hr = P.headRot or 0
    local b0 = coil[1]
    local t0, ty = coil[2], -12 + (coil[3] or 0)

    -- tail: from the back of the bottom loop to the tip
    local tail = P.tail or { -22, -14 }
    local tc = P.tailCtrl or { -26, -3 }
    F.add { shape = K.curve({ b0 - 12, -4 }, tc, tail, 4, 1.2), ramp = "body" }

    -- loops: bottom (widest) then top
    F.add { shape = K.ellipse(b0, -6, 17.5, 6), ramp = "body" }
    F.add { shape = K.ellipse(b0 + 3, -2.2, 10, 2.2), ramp = "belly", seam = false, outline = false, flat = true }
    F.add { shape = K.ellipse(t0 - 2, ty - 1, 13.5, 5.5), ramp = "body" }

    -- neck: from the top loop up to the head
    local n0 = { t0 + 3, ty - 1 }
    local nc = P.neck or { hx - 8, (ty + hy) / 2 }
    local n1 = { hx - 3, hy + 4 }
    F.add { shape = K.curve(n0, nc, n1, 6.2, 5.2), ramp = "body" }
    F.add { shape = K.curve({ n0[1] + 3, n0[2] - 1 }, { nc[1] + 3.5, nc[2] }, { n1[1] + 3, n1[2] + 1 }, 3, 2.4),
      ramp = "belly", seam = false, outline = false }

    -- bands on the loops and the back of the neck (darker green, part of the body)
    local band = { ramp = "cheek", seam = false, outline = false, flat = true }
    local function spot(x, y, rx, ry, rot)
      local s = { shape = K.ellipse(x, y, rx, ry, rot) }
      for k, v in pairs(band) do s[k] = v end
      F.add(s)
    end
    spot(b0 - 10, -6.5, 2.5, 2.2)
    spot(b0 - 1, -7.5, 2.6, 2)
    spot(b0 + 9, -6.5, 2.5, 2.2)
    spot(t0 - 9, ty - 0.5, 2.3, 2)
    spot(t0 - 1, ty - 1.5, 2.4, 1.8)
    local mx, my = (n0[1] + 2 * nc[1] + n1[1]) / 4 - 3, (n0[2] + 2 * nc[2] + n1[2]) / 4
    spot(mx, my, 2.2, 2.2)

    -- head and snout (one shape for outlines: same group)
    F.add { shape = K.ellipse(hx, hy, 11, 9, hr), ramp = "body", group = "head" }
    F.add { shape = K.ellipse(hx + 7 + hr * 2, hy + 2 + hr * 5, 7, 6, hr), ramp = "body", group = "head" }
    spot(hx - 8, hy - 2, 2, 2.4, hr)

    -- face
    local X, W, G, R = pal.outline, pal.white, pal.glow, r.accent[2]
    local eye = EYES[P.eyes or "open"]
    F.stamp(hx - 6, hy - 4, eye, { X = X, W = W, G = G })
    F.stamp(hx + 1, hy - 4, eye, { X = X, W = W, G = G })
    if P.eyes == "fierce" or P.eyes == "glare" then
      F.stamp(hx - 6, hy - 6, { "XX...", "..XXX" }, { X = X })
      F.stamp(hx + 1, hy - 6, { "XX...", "..XXX" }, { X = X })
    end
    -- nostril
    F.stamp(hx + 11, hy, { "X" }, { X = r.dark[2] })
    if P.mouth then F.stamp(hx + 5, hy + 5, MOUTHS[P.mouth], { X = X, R = R }) end
    if P.tongue then F.stamp(hx + 13, hy + 3, { "....R", "RRRR.", "....R" }, { R = R }) end

    for _, name in ipairs(P.fx or {}) do (FX[name] or error("unknown fx " .. name))(F, pal, P) end
  end

  -- ---------------------------------------------------------------- animations

  local HEAD = { 7, -33 }

  local function run(i)
    local a = (i - 1) / 6 * 2 * math.pi
    local s = math.sin(a)
    return {
      ms = 80,
      coil = { 2 * s, -2 * s, math.abs(math.cos(a)) * -1 },
      head = { 9, -32 + math.abs(s) * 1.5 },
      neck = { 1 - 2 * s, -22 },
      headRot = 0.08,
      tail = { -24, -10 + 4 * math.sin(a + 1) },
      tailCtrl = { -24, -2 },
      fx = (i == 1 or i == 4) and { "dust-back" } or nil,
    }
  end

  M.tags = {
    idle = {
      { ms = 240, head = HEAD },
      { ms = 240, head = { 7, -32 }, coil = { 0, 0, 0.5 }, tongue = true },
      { ms = 160, head = { 8, -32 }, coil = { 0, 0, 0.5 } },
      { ms = 160, head = HEAD, eyes = "closed" },
    },
    run = { run(1), run(2), run(3), run(4), run(5), run(6) },
    jump = {
      -- rise: spring up, loops pulled tight, tail trailing
      { ms = 100, sx = 0.92, sy = 1.08, head = { 8, -35 }, neck = { 2, -24 }, coil = { 0, 1, -1 },
        tail = { -16, 1 }, tailCtrl = { -22, -4 } },
      -- apex: loops loose, tail up
      { ms = 100, head = { 8, -34 }, coil = { 2, -2, 0 }, tail = { -24, -20 }, tailCtrl = { -27, -6 }, mouth = "smile" },
      -- fall
      { ms = 100, sx = 1.04, sy = 0.96, head = { 7, -32 }, coil = { 0, 0, 1 }, tail = { -25, -18 } },
    },
    spike = {
      -- wind-up: neck coiled back like a spring
      { ms = 70, head = { -1, -38 }, headRot = -0.15, neck = { 8, -22 }, coil = { 0, 1, 0 },
        eyes = "fierce", tail = { -22, -22 } },
      -- strike: head snaps forward and up
      { ms = 60, head = { 13, -40 }, headRot = 0.1, neck = { 0, -28 }, coil = { -1, -1, 0 },
        eyes = "fierce", mouth = "open", fx = { "swoosh" }, tail = { -25, -10 } },
      -- follow-through
      { ms = 80, head = { 13, -33 }, headRot = 0.2, neck = { 3, -26 }, eyes = "fierce", mouth = "open",
        fx = { "swoosh-fade" }, tail = { -24, -12 } },
      { ms = 120, head = { 9, -33 }, headRot = 0.05, tail = { -23, -14 } },
    },
    ["dive-forward"] = {
      -- launch: everything leans toward the net
      { ms = 80, head = { 14, -24 }, headRot = 0.2, neck = { 6, -16 }, coil = { -2, -1, 2 },
        eyes = "fierce", tail = { -24, -18 }, tailCtrl = { -24, -6 } },
      -- flat out along the sand, head first
      { ms = 110, head = { 17, -11 }, headRot = 0.05, neck = { 8, -7 }, coil = { -5, -5, 5 },
        eyes = "fierce", mouth = "open", tail = { -26, -16 }, tailCtrl = { -26, -4 }, fx = { "dust-front" } },
      { ms = 140, head = { 18, -10 }, headRot = 0.05, neck = { 9, -6 }, coil = { -5, -5, 5 },
        eyes = "closed", tail = { -27, -9 }, tailCtrl = { -26, -3 }, fx = { "dust-front" } },
    },
    ["dive-back"] = {
      -- thrown backwards, still looking at the ball
      { ms = 80, head = { -6, -28 }, headRot = -0.2, neck = { 6, -24 }, coil = { 3, 4, 2 },
        eyes = "fierce", tail = { -18, -4 }, tailCtrl = { -24, -2 } },
      { ms = 110, head = { -13, -13 }, headRot = -0.1, neck = { 0, -16 }, coil = { 5, 6, 5 },
        eyes = "fierce", mouth = "open", tail = { 22, -14 }, tailCtrl = { 20, -2 }, fx = { "dust-back" } },
      { ms = 140, head = { -13, -11 }, headRot = -0.05, neck = { 0, -14 }, coil = { 5, 6, 5 },
        eyes = "closed", tail = { 22, -10 }, tailCtrl = { 20, -2 } },
    },
    skill = {
      -- Stone Gaze: rear up tall ...
      { ms = 100, head = { 6, -40 }, neck = { 0, -26 }, coil = { 0, 0, -1 }, eyes = "fierce", tail = { -24, -20 }, fx = { "glow" } },
      -- ... and glare
      { ms = 100, head = { 9, -41 }, headRot = 0.05, neck = { 1, -27 }, coil = { 0, 0, -1 }, eyes = "glare", mouth = "open",
        tail = { -25, -22 }, fx = { "gaze", "glow" } },
      { ms = 120, head = { 9, -41 }, headRot = 0.05, neck = { 1, -27 }, coil = { 0, 0, -1 }, eyes = "glare",
        tail = { -25, -22 }, fx = { "gaze" } },
    },
    win = {
      { ms = 160, head = { 5, -35 }, headRot = -0.1, eyes = "happy", mouth = "smile", tongue = true, tail = { -24, -20 }, fx = { "stars" } },
      { ms = 160, head = { 8, -37 }, coil = { 0, 0, -1 }, eyes = "happy", mouth = "smile", tail = { -25, -24 } },
      { ms = 160, head = { 10, -35 }, headRot = 0.1, eyes = "happy", mouth = "smile", tongue = true, tail = { -24, -20 }, fx = { "stars" } },
      { ms = 160, head = { 8, -34 }, coil = { 0, 0, 0.5 }, eyes = "happy", mouth = "smile", tail = { -23, -16 } },
    },
    lose = {
      { ms = 300, head = { 11, -24 }, headRot = 0.3, neck = { 5, -22 }, eyes = "sad", mouth = "frown",
        tail = { -24, -3 }, tailCtrl = { -20, -1 }, fx = { "sweat" } },
      { ms = 300, head = { 11, -23 }, headRot = 0.32, neck = { 5, -21 }, eyes = "sad", mouth = "frown",
        tail = { -25, -2 }, tailCtrl = { -20, -1 } },
      { ms = 400, head = { 11, -22 }, headRot = 0.34, neck = { 5, -20 }, coil = { 0, 0, 1 }, eyes = "closed", mouth = "frown",
        tail = { -25, -2 }, tailCtrl = { -20, -1 } },
    },
  }

  -- every pose needs a head position
  for _, list in pairs(M.tags) do
    for _, pose in ipairs(list) do pose.head = pose.head or HEAD end
  end

  return M
end
