-- Goat: scripted final art (tools/aseprite/draw-art.sh goat).
-- A cream chibi mountain goat: long face with a pink muzzle and a pointed beard, horns that
-- curve back over the head, floppy side ears, a short perky tail and dark hooves. Size 4: the
-- body fills the 44 px hitbox. Kept apart from the Ox by the swept-back horns, the beard and
-- the narrower head.
--
-- Rig space: art px, feet at (0, 0), facing right, y down. Pose fields (all optional):
--   bob          body, arms and head move down (+) or up (-)
--   head         { dx, dy } head offset; headRot tilts it
--   feet         { back = {x, y}, front = {x, y} } hoof positions
--   hands        { back = {x, y}, front = {x, y} } relative to the shoulders
--   frontArm     "front" (default), "behind" the torso, or "head" (behind the head)
--   tail         tail swing: -1 (down) .. 1 (up)
--   eyes         open | closed | happy | sad | fierce
--   mouth        nil | open | smile | frown
--   fx           list of effect names (see FX)
--   sx sy rot pivot dx dy  whole-frame transform (kit.lua)

return function(K)
  local M = {}

  local FEET = { back = { -7, 0 }, front = { 7, 0 } }
  local HANDS = { back = { -3, 8 }, front = { 4, 8 } }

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
      local x, y = S(-11, 0)
      for _, d in ipairs({ { 0, -1 }, { -2, -2 }, { -4, 0 }, { -3, -3 }, { -6, -1 } }) do plot(x + d[1], y + d[2], pal.dust) end
    end)
  end
  FX["dust-front"] = function(F, pal)
    F.effect(function(plot)
      for _, d in ipairs({ { 54, 60 }, { 57, 58 }, { 59, 60 }, { 61, 57 }, { 62, 60 }, { 56, 61 }, { 60, 59 } }) do plot(d[1], d[2], pal.dust) end
    end)
  end
  FX.swoosh = function(F, pal)
    F.effect(function(plot, S)
      for i = 0, 14 do
        local a = -2.2 + i * 0.13
        local x, y = S(5 + 21 * math.cos(a), -28 + 21 * math.sin(a))
        plot(x, y, pal.white)
        if i % 2 == 0 and i > 2 then plot(x - 1, y + 1, pal.white) end
      end
    end)
  end
  FX["swoosh-fade"] = function(F, pal)
    F.effect(function(plot, S)
      for i = 6, 14, 2 do
        local a = -2.2 + i * 0.13
        local x, y = S(5 + 21 * math.cos(a), -28 + 21 * math.sin(a))
        plot(x, y, pal.white)
      end
    end)
  end
  FX.glow = function(F, pal)
    F.effect(function(plot)
      for _, d in ipairs({ { 7, 16 }, { 57, 20 }, { 4, 36 }, { 60, 38 }, { 14, 5 }, { 50, 4 } }) do sparkle(plot, d[1], d[2], pal.glow) end
    end)
  end
  -- Mountain: the ground cracks and rises as rocky steps on both sides, with up arrows
  FX.rise = function(F, pal)
    F.effect(function(plot)
      local function ledge(x0, x1, y)
        for x = x0, x1 do plot(x, y, pal.outline) plot(x, y + 1, pal.dust) end
        plot(x0, y + 1, pal.outline) plot(x1, y + 1, pal.outline)
      end
      ledge(0, 9, 58) ledge(2, 7, 55)
      ledge(54, 63, 58) ledge(56, 61, 55)
      local function arrow(x, y)
        plot(x, y, pal.glow) plot(x - 1, y + 1, pal.glow) plot(x + 1, y + 1, pal.glow)
        plot(x, y + 1, pal.glow) plot(x, y + 2, pal.glow) plot(x, y + 3, pal.glow)
      end
      arrow(5, 47) arrow(58, 47) arrow(2, 38) arrow(61, 38)
      for _, d in ipairs({ { 12, 60 }, { 14, 58 }, { 50, 58 }, { 52, 60 }, { 11, 56 }, { 53, 55 } }) do plot(d[1], d[2], pal.dust) end
    end)
  end
  FX.sweat = function(F, pal)
    F.stamp(-11, -44, { ".X.", "XWX", "XWX", ".X." }, { X = pal.outline, W = pal.white }, "fx")
  end
  FX.stars = function(F, pal)
    F.effect(function(plot)
      sparkle(plot, 8, 8, pal.glow)
      sparkle(plot, 56, 12, pal.glow)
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
    smile = { "X..X", ".XX." },
    frown = { ".XX.", "X..X" },
  }

  function M.draw(F, P, pal)
    local r = pal.ramps
    local bob = P.bob or 0
    local feet = with(FEET, P.feet)
    local hands = with(HANDS, P.hands)
    local hx, hy = 4 + (P.head and P.head[1] or 0), -32 + bob + (P.head and P.head[2] or 0)
    local tx, ty = 0, -16 + bob
    local hr = P.headRot or 0
    local tail = P.tail or 0

    -- short perky tail
    F.add { shape = K.ellipse(-12, ty - 4 - tail * 3, 3, 4.5, -0.6 - tail * 0.5), ramp = "body" }

    -- back horn and back ear behind the head
    local function horn(x, y)
      F.add { shape = K.tube((function()
        local pts = K.bezier({ x, y }, { x - 3, y - 13 }, { x - 13, y - 8 }, 10)
        for _, p in ipairs(pts) do p[3] = 2.8 - 1.8 * p[3] end
        return pts
      end)()), ramp = "accent" }
    end
    horn(hx - 4, hy - 7)
    F.add { shape = K.ellipse(hx - 12, hy - 1, 6, 2.6, 0.5), ramp = "body" }

    local function arm(sx, sy, h)
      local ex, ey = sx + h[1], sy + h[2]
      F.add { shape = K.curve({ sx, sy }, { (sx + ex) / 2, (sy + ey) / 2 }, { ex, ey }, 3.3, 3), ramp = "body" }
      F.add { shape = K.ellipse(ex, ey, 3, 3), ramp = "dark" }
    end
    local function leg(hipX, foot)
      local fx, fy = foot[1], foot[2]
      F.add { shape = K.curve({ hipX, ty + 6 }, { (hipX + fx) / 2, (ty + 6 + fy - 3) / 2 }, { fx, fy - 3 }, 4, 3.6), ramp = "body" }
      F.add { shape = K.ellipse(fx + 0.5, fy - 2, 4.4, 2.4), ramp = "dark" }
    end
    arm(-5, ty - 5, hands.back)
    leg(-6, feet.back)
    leg(6, feet.front)
    if P.frontArm == "behind" then arm(6, ty - 4, hands.front) end

    -- torso: a shaggy cream coat with a lighter chest
    F.add { shape = K.ellipse(tx, ty, 14, 12.5), ramp = "body" }
    F.add { shape = K.ellipse(tx + 4, ty + 1, 7.5, 8.5), ramp = "belly", seam = false, outline = false }

    if P.frontArm == "head" then arm(6, ty - 4, hands.front) end

    -- beard under the chin, then head, muzzle, front horn and ear
    F.add { shape = K.curve({ hx + 8, hy + 8 }, { hx + 8, hy + 14 }, { hx + 5, hy + 18 }, 3, 0.8), ramp = "belly" }
    F.add { shape = K.ellipse(hx, hy, 12, 11, hr), ramp = "body" }
    F.add { shape = K.ellipse(hx + 9, hy + 4, 6.5, 4.6, 0.5 + hr), ramp = "cheek" }
    horn(hx + 2, hy - 9)
    F.add { shape = K.ellipse(hx - 9, hy + 1, 6.5, 2.8, 0.45), ramp = "body" }

    if P.frontArm == nil or P.frontArm == "front" then arm(6, ty - 4, hands.front) end

    -- face
    local X, W = pal.outline, pal.white
    local eyes = EYES[P.eyes or "open"]
    local eyeY = hy - 3
    if P.eyes == "happy" then eyeY = eyeY + 1 end
    F.stamp(hx - 1, eyeY, eyes, { X = X, W = W })
    F.stamp(hx + 5, eyeY, eyes, { X = X, W = W })
    if P.eyes == "fierce" then
      F.stamp(hx - 2, eyeY - 2, { "XX.", "..X" }, { X = X })
      F.stamp(hx + 4, eyeY - 2, { "XX.", "..X" }, { X = X })
    elseif P.eyes == "sad" then
      F.stamp(hx - 2, eyeY - 1, { "..X", "XX." }, { X = X })
      F.stamp(hx + 4, eyeY - 1, { "..X", "XX." }, { X = X })
    end
    F.stamp(hx + 12, hy + 5, { "D" }, { D = r.dark[2] })
    F.stamp(hx - 3, hy + 3, { "CC" }, { C = r.accent[1] })
    if P.mouth then F.stamp(hx + 8, hy + 7, MOUTHS[P.mouth], { X = X, R = r.cheek[3] }) end

    for _, name in ipairs(P.fx or {}) do (FX[name] or error("unknown fx " .. name))(F, pal) end
  end

  -- ---------------------------------------------------------------- animations

  -- a sturdy trot
  local function run(i)
    local a = (i - 1) / 6 * 2 * math.pi
    local function foot(base, ph)
      return { base + 5 * math.sin(a + ph), -3.5 * math.max(0, math.cos(a + ph)) }
    end
    local swing = 5 * math.sin(a)
    return {
      ms = 100,
      rot = 0.1,
      pivot = { 0, -10 },
      bob = -math.abs(math.sin(a)) * 2 + 1,
      feet = { back = foot(-6, math.pi), front = foot(6, 0) },
      hands = { back = { -3 + swing * 0.6, 7 }, front = { 4 - swing, 7 } },
      tail = 0.4 + 0.4 * math.sin(a),
      head = { 1, 0 },
      fx = (i == 1 or i == 4) and { "dust-back" } or nil,
    }
  end

  local LIFT = { back = { -6, -4 }, front = { 6, -4 } }

  M.tags = {
    idle = {
      { ms = 240 },
      { ms = 240, bob = 1, tail = 0.4, hands = { front = { 4, 7 } } },
      { ms = 240, bob = 1, tail = 0.6, head = { 0, 1 }, headRot = -0.05, hands = { front = { 4, 7 } } },
      { ms = 160, eyes = "closed", tail = 0.2 },
    },
    run = { run(1), run(2), run(3), run(4), run(5), run(6) },
    jump = {
      { ms = 100, sx = 0.94, sy = 1.06, feet = { back = { -5, 1 }, front = { 5, 1 } },
        hands = { back = { -9, -18 }, front = { 14, -17 } }, frontArm = "head", tail = -0.5 },
      { ms = 100, feet = LIFT, hands = { back = { -8, -3 }, front = { 10, -4 } }, tail = 0.5, mouth = "smile" },
      { ms = 100, sx = 0.97, sy = 1.03, feet = { back = { -8, 1 }, front = { 8, 1 } },
        hands = { back = { -8, -11 }, front = { 13, -8 } }, frontArm = "head", tail = 0.9 },
    },
    spike = {
      { ms = 70, rot = -0.18, pivot = { 0, -22 }, feet = LIFT, hands = { back = { -2, 8 }, front = { -8, -13 } },
        frontArm = "behind", eyes = "fierce", tail = 0.6 },
      { ms = 60, rot = 0.28, pivot = { 0, -22 }, feet = LIFT, hands = { back = { -6, 4 }, front = { 12, -25 } }, frontArm = "head",
        eyes = "fierce", mouth = "open", fx = { "swoosh" }, tail = 1 },
      { ms = 80, rot = 0.22, pivot = { 0, -22 }, feet = LIFT, hands = { back = { -5, 6 }, front = { 11, 3 } },
        eyes = "fierce", mouth = "open", fx = { "swoosh-fade" }, tail = 0.6 },
      { ms = 120, rot = 0.08, pivot = { 0, -22 }, feet = LIFT, hands = { front = { 7, 6 } }, tail = 0.3 },
    },
    ["dive-forward"] = {
      { ms = 80, rot = 0.6, pivot = { 0, -12 }, dx = -8, dy = 3, feet = { back = { -8, 0 }, front = { 4, -2 } },
        hands = { back = { 5, -11 }, front = { 8, -11 } }, eyes = "fierce", tail = 1 },
      { ms = 110, rot = 1.15, pivot = { 0, -12 }, dx = -13, dy = 7, feet = { back = { -8, -1 }, front = { -3, -2 } },
        hands = { back = { 5, -13 }, front = { 8, -14 } }, eyes = "fierce", mouth = "open", tail = 1, fx = { "dust-front" } },
      { ms = 140, rot = 1.17, pivot = { 0, -12 }, dx = -11, dy = 7, feet = { back = { -8, -1 }, front = { -3, -2 } },
        hands = { back = { 5, -13 }, front = { 8, -14 } }, eyes = "closed", tail = 0.6, fx = { "dust-front" } },
    },
    ["dive-back"] = {
      { ms = 80, rot = -0.42, pivot = { 0, -12 }, dx = 7, dy = 4, feet = { back = { -5, 0 }, front = { 9, -3 } },
        hands = { back = { 2, -13 }, front = { 7, -13 } }, eyes = "fierce", tail = -0.6 },
      { ms = 110, rot = -1.1, pivot = { 0, -12 }, dx = 11, dy = 7, feet = { back = { -4, -2 }, front = { 10, -5 } },
        hands = { back = { 6, -12 }, front = { 11, -9 } }, eyes = "fierce", mouth = "open", tail = -1, fx = { "dust-back" } },
      { ms = 140, rot = -1.12, pivot = { 0, -12 }, dx = 11, dy = 7, feet = { back = { -4, -2 }, front = { 10, -5 } },
        hands = { back = { 6, -12 }, front = { 11, -9 } }, eyes = "closed", tail = -1 },
    },
    skill = {
      -- Mountain: rear back, horns high, one hoof raised ...
      { ms = 100, rot = -0.22, pivot = { 0, -6 }, head = { -2, -1 }, headRot = -0.25, feet = { front = { 10, -9 } },
        hands = { back = { -9, -17 }, front = { 14, -17 } }, frontArm = "head", eyes = "fierce", mouth = "open", tail = 1, fx = { "glow" } },
      -- ... slam the horns and hoof down ...
      { ms = 100, rot = 0.3, pivot = { 0, -6 }, bob = 1, head = { 2, 3 }, headRot = 0.35, feet = { back = { -9, 0 }, front = { 9, 0 } },
        hands = { back = { -6, 6 }, front = { 9, 7 } }, eyes = "fierce", tail = 0.4, fx = { "glow", "dust-front" } },
      -- ... and the ground rises
      { ms = 120, sx = 0.94, sy = 1.08, dy = -2, feet = { back = { -9, 0 }, front = { 9, 0 } },
        hands = { back = { -10, -17 }, front = { 15, -17 } }, frontArm = "head", eyes = "fierce", mouth = "open", tail = 1, fx = { "rise", "glow" } },
    },
    win = {
      { ms = 160, hands = { back = { -9, -18 }, front = { 14, -18 } }, frontArm = "head", eyes = "happy", mouth = "open", tail = 0.8, fx = { "stars" } },
      { ms = 160, dy = -4, feet = LIFT, hands = { back = { -10, -21 }, front = { 15, -21 } }, frontArm = "head", eyes = "happy", mouth = "open", tail = 1 },
      { ms = 160, dy = -2, feet = LIFT, hands = { back = { -10, -20 }, front = { 15, -20 } }, frontArm = "head", eyes = "happy", mouth = "open", tail = 0.9, fx = { "stars" } },
      { ms = 160, sx = 1.05, sy = 0.95, hands = { back = { -9, -16 }, front = { 14, -15 } }, frontArm = "head", eyes = "happy", mouth = "smile", tail = 0.6 },
    },
    lose = {
      { ms = 300, bob = 2, head = { 1, 3 }, headRot = 0.12, rot = 0.06, pivot = { 0, -10 }, hands = { back = { -2, 9 }, front = { 2, 9 } },
        eyes = "sad", mouth = "frown", tail = -1, fx = { "sweat" } },
      { ms = 300, bob = 2, head = { 1, 4 }, headRot = 0.14, rot = 0.07, pivot = { 0, -10 }, hands = { back = { -2, 9 }, front = { 2, 9 } },
        eyes = "sad", mouth = "frown", tail = -0.9 },
      { ms = 400, bob = 3, sx = 1.03, sy = 0.97, head = { 1, 4 }, headRot = 0.14, rot = 0.07, pivot = { 0, -10 },
        hands = { back = { -2, 9 }, front = { 2, 9 } }, eyes = "closed", mouth = "frown", tail = -1 },
    },
  }

  return M
end
