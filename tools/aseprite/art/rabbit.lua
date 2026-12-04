-- Rabbit: scripted final art (tools/aseprite/draw-art.sh rabbit).
-- A small white bunny: round head, tall pink-lined ears, long feet, a cotton tail, pink
-- nose and blush. It hops instead of running. Size 2: the smallest animal, the body fills
-- the 36 px hitbox and the ears stick out above it.
--
-- Rig space: art px, feet at (0, 0), facing right, y down. Pose fields (all optional):
--   bob          body, arms and head move down (+) or up (-)
--   head         { dx, dy } head offset; headRot tilts it
--   ears         { back, front } tilt in radians from upright (+ = swept back)
--   feet         { back = {x, y}, front = {x, y} } foot positions
--   hands        { back = {x, y}, front = {x, y} } relative to the shoulders
--   frontArm     "front" (default), "behind" the torso, or "head" (behind the head)
--   eyes         open | closed | happy | sad | fierce
--   mouth        nil | open | smile | frown
--   fx           list of effect names (see FX)
--   sx sy rot pivot dx dy  whole-frame transform (kit.lua)

return function(K)
  local M = {}

  local FEET = { back = { -5, 0 }, front = { 6, 0 } }
  local HANDS = { back = { -2, 7 }, front = { 3, 7 } }
  local EARS = { 0.25, 0.05 }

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
      local x, y = S(-9, 0)
      for _, d in ipairs({ { 0, -1 }, { -2, -2 }, { -4, 0 }, { -3, -3 }, { -6, -1 } }) do plot(x + d[1], y + d[2], pal.dust) end
    end)
  end
  FX["dust-both"] = function(F, pal)
    F.effect(function(plot, S)
      for _, side in ipairs({ -1, 1 }) do
        local x, y = S(side * 11, 0)
        for _, d in ipairs({ { 0, -1 }, { 2, -2 }, { 4, 0 }, { 3, -3 } }) do plot(x + side * d[1], y + d[2], pal.dust) end
      end
    end)
  end
  FX["dust-front"] = function(F, pal)
    F.effect(function(plot)
      for _, d in ipairs({ { 54, 60 }, { 57, 58 }, { 59, 60 }, { 61, 57 }, { 56, 61 }, { 60, 59 } }) do plot(d[1], d[2], pal.dust) end
    end)
  end
  FX.swoosh = function(F, pal)
    F.effect(function(plot, S)
      for i = 0, 13 do
        local a = -2.2 + i * 0.13
        local x, y = S(4 + 19 * math.cos(a), -24 + 19 * math.sin(a))
        plot(x, y, pal.white)
        if i % 2 == 0 and i > 2 then plot(x - 1, y + 1, pal.white) end
      end
    end)
  end
  FX["swoosh-fade"] = function(F, pal)
    F.effect(function(plot, S)
      for i = 6, 13, 2 do
        local a = -2.2 + i * 0.13
        local x, y = S(4 + 19 * math.cos(a), -24 + 19 * math.sin(a))
        plot(x, y, pal.white)
      end
    end)
  end
  FX.glow = function(F, pal)
    F.effect(function(plot)
      for _, d in ipairs({ { 9, 22 }, { 55, 24 }, { 6, 40 }, { 58, 42 }, { 14, 10 }, { 50, 12 } }) do sparkle(plot, d[1], d[2], pal.glow) end
    end)
  end
  -- Moon Leap: a crescent moon over the launch
  FX.moon = function(F, pal)
    F.stamp(44, 2, { ".GGG.", "GG...", "G....", "G....", "GG...", ".GGG." }, { G = pal.glow }, "fx")
    F.effect(function(plot)
      for _, d in ipairs({ { 26, 58 }, { 38, 58 } }) do sparkle(plot, d[1], d[2], pal.glow) end
    end)
  end
  FX.sweat = function(F, pal)
    F.stamp(-10, -38, { ".X.", "XWX", "XWX", ".X." }, { X = pal.outline, W = pal.white }, "fx")
  end
  FX.stars = function(F, pal)
    F.effect(function(plot)
      sparkle(plot, 9, 14, pal.glow)
      sparkle(plot, 56, 16, pal.glow)
    end)
  end

  -- ---------------------------------------------------------------- face stamps
  local EYES = {
    open = { "XW", "XX", "XX" },
    closed = { "..", "..", "XX" },
    happy = { ".X.", "X.X" },
    sad = { "..", "XX", "XW" },
    fierce = { "XW", "XX", "XX" },
  }
  local MOUTHS = {
    open = { "XXX", "XRX", ".X." },
    smile = { "X.X", ".X." },
    frown = { ".X.", "X.X" },
  }

  function M.draw(F, P, pal)
    local r = pal.ramps
    local bob = P.bob or 0
    local feet = with(FEET, P.feet)
    local hands = with(HANDS, P.hands)
    local ears = P.ears or EARS
    local hx, hy = 3 + (P.head and P.head[1] or 0), -26 + bob + (P.head and P.head[2] or 0)
    local tx, ty = 0, -12 + bob
    local hr = P.headRot or 0

    local function ear(bx, by, tilt, len)
      local tipX, tipY = bx - len * math.sin(tilt), by - len * math.cos(tilt)
      local cx, cy = (bx + tipX) / 2 - 1.5 * math.cos(tilt), (by + tipY) / 2 + 1.5 * math.sin(tilt)
      F.add { shape = K.curve({ bx, by }, { cx, cy }, { tipX, tipY }, 3.4, 2.6), ramp = "body" }
      F.add { shape = K.curve({ bx, by - 1 }, { cx + 0.5, cy }, { tipX + 0.4 * math.cos(tilt), tipY + 2 }, 1.5, 1),
        ramp = "accent", seam = false, outline = false, flat = true }
    end

    -- back ear and cotton tail behind everything
    ear(hx - 4, hy - 6, ears[1], 19)
    F.add { shape = K.ellipse(-10, ty + 3, 4.2, 4), ramp = "belly" }

    local function arm(sx, sy, h)
      local ex, ey = sx + h[1], sy + h[2]
      F.add { shape = K.curve({ sx, sy }, { (sx + ex) / 2, (sy + ey) / 2 }, { ex, ey }, 2.7, 2.4), ramp = "body" }
      F.add { shape = K.ellipse(ex, ey, 2.7, 2.7), ramp = "body" }
    end
    local function foot(f)
      F.add { shape = K.ellipse(f[1] + 1, f[2] - 2, 6, 2.6), ramp = "body" }
    end
    arm(-4, ty - 5, hands.back)
    foot(feet.back)
    if P.frontArm == "behind" then arm(5, ty - 4, hands.front) end

    F.add { shape = K.ellipse(tx, ty, 10.5, 10), ramp = "body" }
    F.add { shape = K.ellipse(tx + 3, ty + 1.5, 6.5, 7), ramp = "belly", seam = false, outline = false }
    foot(feet.front)

    if P.frontArm == "head" then arm(5, ty - 4, hands.front) end

    -- Swept far back, the front ear goes behind the head too.
    local isFrontEarBack = ears[2] > 0.8
    if isFrontEarBack then ear(hx + 1, hy - 8, ears[2], 20) end
    F.add { shape = K.ellipse(hx, hy, 12, 10.5, hr), ramp = "body" }
    if not isFrontEarBack then ear(hx + 3, hy - 8, ears[2], 20) end

    if P.frontArm == nil or P.frontArm == "front" then arm(5, ty - 4, hands.front) end

    -- face
    local X, W, R = pal.outline, pal.white, r.extra[3]
    local eyes = EYES[P.eyes or "open"]
    local eyeY = hy - 3
    if P.eyes == "happy" then eyeY = eyeY + 1 end
    F.stamp(hx - 2, eyeY, eyes, { X = X, W = W })
    F.stamp(hx + 5, eyeY, eyes, { X = X, W = W })
    if P.eyes == "fierce" then
      F.stamp(hx - 3, eyeY - 2, { "XX.", "..X" }, { X = X })
      F.stamp(hx + 4, eyeY - 2, { "XX.", "..X" }, { X = X })
    end
    -- blush and nose
    F.stamp(hx - 4, hy + 2, { "CC" }, { C = r.cheek[2] })
    F.stamp(hx + 7, hy + 2, { "CC" }, { C = r.cheek[2] })
    F.stamp(hx + 10, hy, { "NN" }, { N = r.extra[2] })
    F.stamp(hx + 9, hy + 2, MOUTHS[P.mouth or "smile"], { X = r.dark[2], R = R })

    for _, name in ipairs(P.fx or {}) do (FX[name] or error("unknown fx " .. name))(F, pal) end
  end

  -- ---------------------------------------------------------------- animations

  local TUCK = { back = { -4, -3 }, front = { 6, -3 } }

  M.tags = {
    idle = {
      { ms = 240 },
      { ms = 240, bob = 1, ears = { 0.3, 0.1 } },
      { ms = 200, bob = 1, ears = { 0.3, 0.45 } },
      { ms = 160, eyes = "closed" },
    },
    -- a hop: crouch, push, fly, land
    run = {
      { ms = 80, sx = 1.08, sy = 0.92, bob = 1, feet = { back = { -3, 0 }, front = { 5, 0 } }, ears = { 0.4, 0.25 }, fx = { "dust-back" } },
      { ms = 80, sy = 1.06, dy = -3, rot = 0.12, pivot = { 0, -10 }, feet = { back = { -8, 1 }, front = { 2, 1 } },
        hands = { back = { -4, 6 }, front = { 5, 4 } }, ears = { 0.55, 0.4 } },
      { ms = 80, dy = -6, rot = 0.1, pivot = { 0, -10 }, feet = TUCK, hands = { back = { -4, 5 }, front = { 6, 3 } }, ears = { 0.65, 0.5 } },
      { ms = 80, dy = -5, rot = 0.04, pivot = { 0, -10 }, feet = { back = { -2, -1 }, front = { 8, -1 } }, ears = { 0.5, 0.35 } },
      { ms = 80, dy = -2, feet = { back = { -1, 0 }, front = { 9, 0 } }, ears = { 0.3, 0.15 } },
      { ms = 80, sx = 1.06, sy = 0.94, bob = 1, ears = { 0.2, 0.05 }, fx = { "dust-back" } },
    },
    jump = {
      { ms = 100, sx = 0.93, sy = 1.07, feet = { back = { -4, 1 }, front = { 5, 1 } },
        hands = { back = { -7, -14 }, front = { 12, -14 } }, frontArm = "head", ears = { 0.6, 0.45 } },
      { ms = 100, feet = TUCK, hands = { back = { -8, -3 }, front = { 9, -4 } }, ears = { 0.35, 0.2 }, mouth = "open" },
      { ms = 100, sx = 0.97, sy = 1.03, feet = { back = { -6, 1 }, front = { 8, 1 } },
        hands = { back = { -7, -10 }, front = { 11, -9 } }, frontArm = "head", ears = { -0.1, -0.25 } },
    },
    spike = {
      { ms = 70, rot = -0.2, pivot = { 0, -18 }, feet = TUCK, hands = { back = { -2, 7 }, front = { -8, -12 } },
        frontArm = "behind", eyes = "fierce", ears = { 0.1, -0.1 } },
      { ms = 60, rot = 0.3, pivot = { 0, -18 }, feet = TUCK, hands = { back = { -6, 3 }, front = { 11, -21 } },
        frontArm = "head", eyes = "fierce", mouth = "open", fx = { "swoosh" }, ears = { 0.6, 0.5 } },
      { ms = 80, rot = 0.24, pivot = { 0, -18 }, feet = TUCK, hands = { back = { -5, 5 }, front = { 10, 3 } },
        eyes = "fierce", mouth = "open", fx = { "swoosh-fade" }, ears = { 0.5, 0.4 } },
      { ms = 120, rot = 0.08, pivot = { 0, -18 }, feet = TUCK, hands = { front = { 6, 5 } }, ears = { 0.3, 0.15 } },
    },
    ["dive-forward"] = {
      { ms = 80, rot = 0.65, pivot = { 0, -10 }, dx = -6, dy = 2, feet = { back = { -7, 0 }, front = { 3, -2 } },
        hands = { back = { 5, -10 }, front = { 7, -10 } }, eyes = "fierce", ears = { 0.9, 0.8 } },
      { ms = 110, rot = 1.2, pivot = { 0, -10 }, dx = -9, dy = 5, feet = { back = { -7, -1 }, front = { -2, -2 } },
        hands = { back = { 5, -11 }, front = { 7, -12 } }, eyes = "fierce", mouth = "open", ears = { 1.2, 1.1 }, fx = { "dust-front" } },
      { ms = 140, rot = 1.22, pivot = { 0, -10 }, dx = -8, dy = 5, feet = { back = { -7, -1 }, front = { -2, -2 } },
        hands = { back = { 5, -11 }, front = { 7, -12 } }, eyes = "closed", ears = { 1.3, 1.2 }, fx = { "dust-front" } },
    },
    ["dive-back"] = {
      { ms = 80, rot = -0.45, pivot = { 0, -10 }, dx = 6, dy = 3, feet = { back = { -4, 0 }, front = { 8, -3 } },
        hands = { back = { 2, -11 }, front = { 7, -11 } }, eyes = "fierce", ears = { -0.3, -0.4 } },
      { ms = 110, rot = -1.1, pivot = { 0, -10 }, dx = 9, dy = 5, feet = { back = { -3, -2 }, front = { 9, -4 } },
        hands = { back = { 6, -10 }, front = { 10, -8 } }, eyes = "fierce", mouth = "open", ears = { -0.6, -0.5 }, fx = { "dust-back" } },
      { ms = 140, rot = -1.13, pivot = { 0, -10 }, dx = 9, dy = 5, feet = { back = { -3, -2 }, front = { 9, -4 } },
        hands = { back = { 6, -10 }, front = { 10, -8 } }, eyes = "closed", ears = { -0.7, -0.6 } },
    },
    skill = {
      -- Moon Leap: crouch deep, ears pinned back ...
      { ms = 100, sx = 1.16, sy = 0.82, bob = 1, feet = { back = { -7, 0 }, front = { 8, 0 } },
        hands = { back = { -5, 3 }, front = { 6, 3 } }, eyes = "fierce", ears = { 1.1, 1.0 }, fx = { "glow" } },
      { ms = 100, sx = 1.2, sy = 0.78, bob = 2, feet = { back = { -7, 0 }, front = { 8, 0 } },
        hands = { back = { -6, 2 }, front = { 7, 2 } }, eyes = "fierce", ears = { 1.25, 1.15 }, fx = { "glow" } },
      -- ... and spring for the moon
      { ms = 120, sx = 0.9, sy = 1.12, dy = -3, feet = { back = { -3, 1 }, front = { 4, 1 } },
        hands = { back = { -7, -15 }, front = { 12, -15 } }, frontArm = "head", eyes = "happy", mouth = "open",
        ears = { 0.2, 0.0 }, fx = { "moon", "glow", "dust-both" } },
    },
    win = {
      { ms = 160, hands = { back = { -7, -14 }, front = { 12, -14 } }, frontArm = "head", eyes = "happy", mouth = "open", fx = { "stars" } },
      { ms = 160, dy = -6, feet = TUCK, hands = { back = { -8, -16 }, front = { 13, -16 } }, frontArm = "head", eyes = "happy",
        mouth = "open", ears = { 0.45, 0.3 } },
      { ms = 160, dy = -3, feet = TUCK, hands = { back = { -8, -15 }, front = { 13, -15 } }, frontArm = "head", eyes = "happy",
        mouth = "open", ears = { 0.35, 0.2 }, fx = { "stars" } },
      { ms = 160, sx = 1.06, sy = 0.94, hands = { back = { -7, -12 }, front = { 12, -11 } }, frontArm = "head", eyes = "happy" },
    },
    lose = {
      { ms = 300, bob = 1, head = { 1, 2 }, headRot = 0.1, rot = 0.05, pivot = { 0, -8 }, hands = { back = { -1, 8 }, front = { 2, 8 } },
        eyes = "sad", mouth = "frown", ears = { 2.1, 1.9 }, fx = { "sweat" } },
      { ms = 300, bob = 1, head = { 1, 3 }, headRot = 0.12, rot = 0.06, pivot = { 0, -8 }, hands = { back = { -1, 8 }, front = { 2, 8 } },
        eyes = "sad", mouth = "frown", ears = { 2.2, 2.0 } },
      { ms = 400, bob = 2, sx = 1.03, sy = 0.97, head = { 1, 3 }, headRot = 0.12, rot = 0.06, pivot = { 0, -8 },
        hands = { back = { -1, 8 }, front = { 2, 8 } }, eyes = "closed", mouth = "frown", ears = { 2.25, 2.05 } },
    },
  }

  return M
end
