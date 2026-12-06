-- Rat: scripted final art (tools/aseprite/draw-art.sh rat).
-- A small grey-brown rat: pear-shaped head with a pointed snout and whiskers, round pink-lined
-- ears, pink paws and a long, thin pink tail. Size 1: the smallest animal, the body fills the
-- 32 px hitbox. Kept apart from the Rabbit by the round (not tall) ears, the snout and the tail.
--
-- Rig space: art px, feet at (0, 0), facing right, y down. Pose fields (all optional):
--   bob          body, arms and head move down (+) or up (-)
--   head         { dx, dy } head offset; headRot tilts it
--   feet         { back = {x, y}, front = {x, y} } foot positions
--   hands        { back = {x, y}, front = {x, y} } relative to the shoulders
--   frontArm     "front" (default), "behind" the torso, or "head" (behind the head)
--   tail         tail swing: -1 (down) .. 1 (up)
--   eyes         open | closed | happy | sad | fierce | sly
--   mouth        nil | open | smile | frown | grin
--   fx           list of effect names (see FX)
--   sx sy rot pivot dx dy  whole-frame transform (kit.lua)

return function(K)
  local M = {}

  local FEET = { back = { -5, 0 }, front = { 5, 0 } }
  local HANDS = { back = { -2, 6 }, front = { 3, 6 } }

  local function with(base, over)
    local t = {}
    for k, v in pairs(base) do t[k] = v end
    for k, v in pairs(over or {}) do t[k] = v end
    return t
  end

  local function sparkle(plot, x, y, col)
    plot(x, y, col) plot(x - 1, y, col) plot(x + 1, y, col) plot(x, y - 1, col) plot(x, y + 1, col)
  end

  -- ---------------------------------------------------------------- effects
  local FX = {}
  FX["dust-back"] = function(F, pal)
    F.effect(function(plot, S)
      local x, y = S(-8, 0)
      for _, d in ipairs({ { 0, -1 }, { -2, -2 }, { -4, 0 }, { -3, -3 }, { -6, -1 } }) do plot(x + d[1], y + d[2], pal.dust) end
    end)
  end
  FX["dust-front"] = function(F, pal)
    F.effect(function(plot)
      for _, d in ipairs({ { 52, 60 }, { 55, 58 }, { 57, 60 }, { 59, 57 }, { 54, 61 }, { 58, 59 } }) do plot(d[1], d[2], pal.dust) end
    end)
  end
  FX.swoosh = function(F, pal)
    F.effect(function(plot, S)
      for i = 0, 12 do
        local a = -2.2 + i * 0.13
        local x, y = S(3 + 17 * math.cos(a), -20 + 17 * math.sin(a))
        plot(x, y, pal.white)
        if i % 2 == 0 and i > 2 then plot(x - 1, y + 1, pal.white) end
      end
    end)
  end
  FX["swoosh-fade"] = function(F, pal)
    F.effect(function(plot, S)
      for i = 6, 12, 2 do
        local a = -2.2 + i * 0.13
        local x, y = S(3 + 17 * math.cos(a), -20 + 17 * math.sin(a))
        plot(x, y, pal.white)
      end
    end)
  end
  FX.glow = function(F, pal)
    F.effect(function(plot)
      for _, d in ipairs({ { 10, 26 }, { 54, 28 }, { 8, 44 }, { 57, 46 }, { 16, 14 }, { 48, 16 } }) do sparkle(plot, d[1], d[2], pal.glow) end
    end)
  end
  -- Decoy: two identical little balls pop out of the raised paw ("which one is real?")
  local BALL = { "..XXX..", ".XWWGX.", "XWWGGGX", "XWGGGGX", "XGGGGGX", ".XGGGX.", "..XXX.." }
  FX.twin = function(F, pal)
    F.effect(function(plot)
      sparkle(plot, 46, 14, pal.glow)
    end)
    local map = { X = pal.outline, W = pal.white, G = pal.glow }
    F.stamp(17, -33, BALL, map, "fx", true)
    F.stamp(26, -25, BALL, map, "fx", true)
  end
  FX["twin-hint"] = function(F, pal)
    F.effect(function(plot, S)
      local x, y = S(16, -30)
      sparkle(plot, x, y, pal.glow)
    end)
  end
  FX.sweat = function(F, pal)
    F.stamp(-9, -32, { ".X.", "XWX", "XWX", ".X." }, { X = pal.outline, W = pal.white }, "fx")
  end
  FX.stars = function(F, pal)
    F.effect(function(plot)
      sparkle(plot, 12, 20, pal.glow)
      sparkle(plot, 54, 22, pal.glow)
    end)
  end

  -- ---------------------------------------------------------------- face stamps
  local EYES = {
    open = { "XW", "XX", "XX" },
    closed = { "..", "..", "XX" },
    happy = { ".X.", "X.X" },
    sad = { "..", "XX", "XW" },
    fierce = { "XW", "XX", "XX" },
    -- half-closed, scheming
    sly = { "XX", "XW" },
  }
  local MOUTHS = {
    open = { "XX", "XR", ".X" },
    smile = { "X.X", ".X." },
    frown = { ".X.", "X.X" },
    -- lopsided smirk
    grin = { "..X", "XX." },
  }

  function M.draw(F, P, pal)
    local r = pal.ramps
    local bob = P.bob or 0
    local feet = with(FEET, P.feet)
    local hands = with(HANDS, P.hands)
    local hx, hy = 3 + (P.head and P.head[1] or 0), -21 + bob + (P.head and P.head[2] or 0)
    local tx, ty = 0, -10 + bob
    local hr = P.headRot or 0
    local tail = P.tail or 0

    -- long thin tail behind everything: from the rump, curling back and up
    local tipX, tipY = -27 + tail * 3, -4 - tail * 14
    F.add { shape = K.tube((function()
      local pts = K.bezier({ -7, ty + 5 }, { -22, ty + 10 - tail * 4 }, { tipX, tipY }, 12)
      for _, p in ipairs(pts) do p[3] = 1.7 - 0.9 * p[3] end
      return pts
    end)()), ramp = "accent" }

    -- back ear behind the head
    local function ear(x, y, rad)
      F.add { shape = K.ellipse(x, y, rad, rad), ramp = "body" }
      F.add { shape = K.ellipse(x + 0.6, y + 0.4, rad - 2, rad - 2), ramp = "accent", seam = false, outline = false, flat = true }
    end
    ear(hx - 6, hy - 7, 5)

    local function arm(sx, sy, h)
      local ex, ey = sx + h[1], sy + h[2]
      F.add { shape = K.curve({ sx, sy }, { (sx + ex) / 2, (sy + ey) / 2 }, { ex, ey }, 2.2, 2), ramp = "body" }
      F.add { shape = K.ellipse(ex, ey, 2.2, 2.2), ramp = "accent" }
    end
    local function foot(f)
      F.add { shape = K.ellipse(f[1] + 1, f[2] - 1.8, 4.2, 2.2), ramp = "accent" }
    end
    arm(-3, ty - 4, hands.back)
    foot(feet.back)
    if P.frontArm == "behind" then arm(4, ty - 3, hands.front) end

    -- pear-shaped body: wider at the hips
    F.add { shape = K.ellipse(tx - 1, ty + 1, 9.5, 8.5), ramp = "body" }
    F.add { shape = K.ellipse(tx + 2.5, ty + 2, 5.5, 6), ramp = "belly", seam = false, outline = false }
    foot(feet.front)

    if P.frontArm == "head" then arm(4, ty - 3, hands.front) end

    -- head and pointed snout, front ear on top
    F.add { shape = K.ellipse(hx, hy, 9.5, 8.5, hr), ramp = "body" }
    F.add { shape = K.curve({ hx + 4, hy + 1 }, { hx + 9, hy + 2 }, { hx + 13, hy + 3 }, 5, 2.2), ramp = "body", seam = false }
    F.add { shape = K.ellipse(hx + 6, hy + 4.5, 4.5, 2.6, 0.15), ramp = "belly", seam = false, outline = false }
    ear(hx + 1, hy - 9, 5.4)

    if P.frontArm == nil or P.frontArm == "front" then arm(4, ty - 3, hands.front) end

    -- face
    local X, W = pal.outline, pal.white
    local eyes = EYES[P.eyes or "open"]
    local eyeY = hy - 3
    if P.eyes == "happy" then eyeY = eyeY + 1 end
    if P.eyes == "sly" then eyeY = eyeY + 1 end
    F.stamp(hx + 3, eyeY, eyes, { X = X, W = W })
    if P.eyes == "fierce" then F.stamp(hx + 2, eyeY - 2, { "XX.", "..X" }, { X = X }) end
    if P.eyes == "sly" then F.stamp(hx + 2, eyeY - 2, { "..X", "XX." }, { X = X }) end
    -- pink nose on the snout tip, blush, whiskers
    F.stamp(hx + 14, hy + 1, { "NN", "NN" }, { N = r.accent[2] })
    F.stamp(hx - 1, hy + 2, { "CC" }, { C = r.cheek[2] })
    F.stamp(hx + 13, hy - 1, { "...DD", "DDD..", ".....", ".....", "DDD..", "...DD" }, { D = r.dark[1] })
    if P.mouth then F.stamp(hx + 9, hy + 5, MOUTHS[P.mouth], { X = r.dark[2], R = r.accent[3] }) end

    for _, name in ipairs(P.fx or {}) do (FX[name] or error("unknown fx " .. name))(F, pal) end
  end

  -- ---------------------------------------------------------------- animations

  -- scurry: quick little steps, leaning in
  local function run(i)
    local a = (i - 1) / 6 * 2 * math.pi
    local function foot(base, ph)
      return { base + 5 * math.sin(a + ph), -3 * math.max(0, math.cos(a + ph)) }
    end
    local swing = 4 * math.sin(a)
    return {
      ms = 80,
      rot = 0.18,
      pivot = { 0, -8 },
      bob = -math.abs(math.sin(a)) * 2 + 1,
      feet = { back = foot(-4, math.pi), front = foot(5, 0) },
      hands = { back = { -2 + swing * 0.6, 5 }, front = { 3 - swing, 5 } },
      tail = 0.2 + 0.25 * math.sin(a),
      fx = (i == 1 or i == 4) and { "dust-back" } or nil,
    }
  end

  local TUCK = { back = { -4, -3 }, front = { 5, -3 } }

  M.tags = {
    idle = {
      { ms = 240, tail = 0.1 },
      { ms = 240, bob = 1, tail = 0.3, head = { 0, 1 } },
      { ms = 200, bob = 1, tail = 0.4, head = { 1, 1 }, headRot = 0.08 },
      { ms = 160, eyes = "closed", tail = 0.2 },
    },
    run = { run(1), run(2), run(3), run(4), run(5), run(6) },
    jump = {
      { ms = 100, sx = 0.92, sy = 1.08, feet = { back = { -4, 1 }, front = { 4, 1 } },
        hands = { back = { -6, -12 }, front = { 10, -12 } }, frontArm = "head", tail = -0.5 },
      { ms = 100, feet = TUCK, hands = { back = { -7, -2 }, front = { 8, -3 } }, mouth = "open", tail = 0.5 },
      { ms = 100, sx = 0.97, sy = 1.03, feet = { back = { -6, 1 }, front = { 7, 1 } },
        hands = { back = { -6, -9 }, front = { 10, -8 } }, frontArm = "head", tail = 0.9 },
    },
    spike = {
      { ms = 70, rot = -0.2, pivot = { 0, -16 }, feet = TUCK, hands = { back = { -2, 6 }, front = { -7, -11 } },
        frontArm = "behind", eyes = "fierce", tail = 0.6 },
      { ms = 60, rot = 0.3, pivot = { 0, -16 }, feet = TUCK, hands = { back = { -5, 3 }, front = { 10, -18 } },
        frontArm = "head", eyes = "fierce", mouth = "open", fx = { "swoosh" }, tail = 1 },
      { ms = 80, rot = 0.24, pivot = { 0, -16 }, feet = TUCK, hands = { back = { -4, 4 }, front = { 9, 3 } },
        eyes = "fierce", mouth = "open", fx = { "swoosh-fade" }, tail = 0.7 },
      { ms = 120, rot = 0.08, pivot = { 0, -16 }, feet = TUCK, hands = { front = { 5, 4 } }, tail = 0.3 },
    },
    ["dive-forward"] = {
      { ms = 80, rot = 0.65, pivot = { 0, -8 }, dx = -5, dy = 2, feet = { back = { -6, 0 }, front = { 3, -2 } },
        hands = { back = { 4, -9 }, front = { 6, -9 } }, eyes = "fierce", tail = 1 },
      { ms = 110, rot = 1.2, pivot = { 0, -8 }, dx = -8, dy = 4, feet = { back = { -6, -1 }, front = { -2, -2 } },
        hands = { back = { 4, -10 }, front = { 6, -11 } }, eyes = "fierce", mouth = "open", tail = 1, fx = { "dust-front" } },
      { ms = 140, rot = 1.22, pivot = { 0, -8 }, dx = -7, dy = 4, feet = { back = { -6, -1 }, front = { -2, -2 } },
        hands = { back = { 4, -10 }, front = { 6, -11 } }, eyes = "closed", tail = 0.7, fx = { "dust-front" } },
    },
    ["dive-back"] = {
      { ms = 80, rot = -0.45, pivot = { 0, -8 }, dx = 5, dy = 3, feet = { back = { -3, 0 }, front = { 7, -3 } },
        hands = { back = { 2, -10 }, front = { 6, -10 } }, eyes = "fierce", tail = -0.5 },
      { ms = 110, rot = -1.1, pivot = { 0, -8 }, dx = 8, dy = 4, feet = { back = { -3, -2 }, front = { 8, -4 } },
        hands = { back = { 5, -9 }, front = { 9, -7 } }, eyes = "fierce", mouth = "open", tail = -1, fx = { "dust-back" } },
      { ms = 140, rot = -1.13, pivot = { 0, -8 }, dx = 8, dy = 4, feet = { back = { -3, -2 }, front = { 8, -4 } },
        hands = { back = { 5, -9 }, front = { 9, -7 } }, eyes = "closed", tail = -1 },
    },
    skill = {
      -- Decoy: hunch and rub the paws together, scheming ...
      { ms = 100, sx = 1.08, sy = 0.92, bob = 1, head = { -1, 1 }, headRot = -0.1, hands = { back = { 4, 1 }, front = { 5, 1 } },
        eyes = "sly", mouth = "grin", tail = 1, fx = { "twin-hint" } },
      { ms = 100, sx = 1.1, sy = 0.9, bob = 1, head = { -1, 1 }, headRot = -0.12, hands = { back = { 5, 0 }, front = { 3, 2 } },
        eyes = "sly", mouth = "grin", tail = 0.8, fx = { "twin-hint", "glow" } },
      -- ... then fling a paw up: one ball becomes two
      { ms = 120, sx = 0.94, sy = 1.06, rot = -0.08, pivot = { 0, -10 }, hands = { back = { -6, -4 }, front = { 11, -13 } },
        frontArm = "head", eyes = "happy", mouth = "grin", tail = 1, fx = { "twin", "glow" } },
    },
    win = {
      { ms = 160, hands = { back = { -6, -12 }, front = { 10, -12 } }, frontArm = "head", eyes = "happy", mouth = "open", tail = 0.8, fx = { "stars" } },
      { ms = 160, dy = -5, feet = TUCK, hands = { back = { -7, -14 }, front = { 11, -14 } }, frontArm = "head", eyes = "happy",
        mouth = "open", tail = 1 },
      { ms = 160, dy = -3, feet = TUCK, hands = { back = { -7, -13 }, front = { 11, -13 } }, frontArm = "head", eyes = "happy",
        mouth = "open", tail = 0.9, fx = { "stars" } },
      { ms = 160, sx = 1.06, sy = 0.94, hands = { back = { -6, -10 }, front = { 10, -9 } }, frontArm = "head", eyes = "happy", mouth = "grin", tail = 0.6 },
    },
    lose = {
      { ms = 300, bob = 1, head = { 1, 2 }, headRot = 0.12, rot = 0.05, pivot = { 0, -6 }, hands = { back = { -1, 7 }, front = { 2, 7 } },
        eyes = "sad", mouth = "frown", tail = -1, fx = { "sweat" } },
      { ms = 300, bob = 1, head = { 1, 3 }, headRot = 0.14, rot = 0.06, pivot = { 0, -6 }, hands = { back = { -1, 7 }, front = { 2, 7 } },
        eyes = "sad", mouth = "frown", tail = -1 },
      { ms = 400, bob = 2, sx = 1.03, sy = 0.97, head = { 1, 3 }, headRot = 0.14, rot = 0.06, pivot = { 0, -6 },
        hands = { back = { -1, 7 }, front = { 2, 7 } }, eyes = "closed", mouth = "frown", tail = -1 },
    },
  }

  return M
end
