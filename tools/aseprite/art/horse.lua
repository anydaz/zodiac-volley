-- Horse: scripted final art (tools/aseprite/draw-art.sh horse).
-- A chestnut chibi pony: long head with a pale muzzle and a white blaze, pointed ears, a dark
-- mane from the forelock down the neck, a long flowing dark tail and dark hooves. Size 2: the
-- body fills the 36 px hitbox; ears, mane and tail stick out.
--
-- Rig space: art px, feet at (0, 0), facing right, y down. Pose fields (all optional):
--   bob          body, arms and head move down (+) or up (-)
--   head         { dx, dy } head offset; headRot tilts it
--   feet         { back = {x, y}, front = {x, y} } hoof positions
--   hands        { back = {x, y}, front = {x, y} } relative to the shoulders
--   frontArm     "front" (default), "behind" the torso, or "head" (behind the head)
--   tail         tail swing: -1 (hanging) .. 1 (streaming back)
--   mane         mane flow: 0 (resting) .. 1 (blown back)
--   eyes         open | closed | happy | sad | fierce
--   mouth        nil | open | smile | frown
--   fx           list of effect names (see FX)
--   sx sy rot pivot dx dy  whole-frame transform (kit.lua)

return function(K)
  local M = {}

  local FEET = { back = { -6, 0 }, front = { 6, 0 } }
  local HANDS = { back = { -2, 7 }, front = { 3, 7 } }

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
      local x, y = S(-10, 0)
      for _, d in ipairs({ { 0, -1 }, { -2, -2 }, { -4, 0 }, { -3, -3 }, { -6, -1 } }) do plot(x + d[1], y + d[2], pal.dust) end
    end)
  end
  FX["dust-big"] = function(F, pal)
    F.effect(function(plot)
      for _, d in ipairs({ { 2, 59 }, { 4, 56 }, { 6, 60 }, { 8, 57 }, { 10, 59 }, { 3, 53 }, { 7, 54 }, { 12, 61 }, { 13, 58 } }) do
        plot(d[1], d[2], pal.dust)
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
  -- Blazing dash: hot streaks trailing behind the charge
  FX.blaze = function(F, pal)
    F.effect(function(plot)
      for _, l in ipairs({ { 1, 30, 14 }, { 3, 38, 12 }, { 0, 46, 16 }, { 5, 53, 10 } }) do
        local x0, y, len = l[1], l[2], l[3]
        for x = x0, x0 + len do plot(x, y, (x < x0 + len // 2) and pal.glow or pal.white) end
      end
    end)
  end
  -- nostril snorts while winding up
  FX.snort = function(F, pal)
    F.effect(function(plot, S)
      local x, y = S(18, -22)
      for _, d in ipairs({ { 0, 0 }, { 2, -1 }, { 3, 1 }, { 5, 0 }, { 4, -2 } }) do plot(x + d[1], y + d[2], pal.white) end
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
    smile = { "X..X", ".XX." },
    frown = { ".XX.", "X..X" },
  }

  function M.draw(F, P, pal)
    local r = pal.ramps
    local bob = P.bob or 0
    local feet = with(FEET, P.feet)
    local hands = with(HANDS, P.hands)
    local hx, hy = 3 + (P.head and P.head[1] or 0), -25 + bob + (P.head and P.head[2] or 0)
    local tx, ty = 0, -12 + bob
    local hr = P.headRot or 0
    local tail = P.tail or 0
    local mane = P.mane or 0

    -- flowing tail behind everything: two strands from the rump
    local tipX, tipY = -19 - tail * 5, ty + 13 - tail * 13
    F.add { shape = K.curve({ -8, ty - 2 }, { -18, ty - 4 - tail * 2 }, { tipX, tipY }, 3.2, 2.2), ramp = "accent" }
    F.add { shape = K.curve({ -9, ty }, { -16, ty + 2 }, { tipX + 3, tipY + 2 - tail * 2 }, 2.4, 1.4), ramp = "accent" }

    -- back ear behind the head
    local function ear(x, y, lean)
      F.add { shape = K.curve({ x, y }, { x - 1 + lean, y - 4 }, { x + lean * 2, y - 8 }, 2.8, 1), ramp = "body" }
    end
    ear(hx - 5, hy - 6, -0.8 - mane)

    local function arm(sx, sy, h)
      local ex, ey = sx + h[1], sy + h[2]
      F.add { shape = K.curve({ sx, sy }, { (sx + ex) / 2, (sy + ey) / 2 }, { ex, ey }, 2.6, 2.4), ramp = "body" }
      F.add { shape = K.ellipse(ex, ey, 2.6, 2.6), ramp = "dark" }
    end
    local function leg(hipX, foot)
      local fx, fy = foot[1], foot[2]
      F.add { shape = K.curve({ hipX, ty + 5 }, { (hipX + fx) / 2, (ty + 5 + fy - 2) / 2 }, { fx, fy - 2.5 }, 3.2, 2.8), ramp = "body" }
      F.add { shape = K.ellipse(fx + 0.5, fy - 1.8, 3.6, 2.2), ramp = "dark" }
    end
    arm(-4, ty - 4, hands.back)
    leg(-5, feet.back)
    leg(5, feet.front)
    if P.frontArm == "behind" then arm(5, ty - 3, hands.front) end

    F.add { shape = K.ellipse(tx, ty, 11, 10), ramp = "body" }
    F.add { shape = K.ellipse(tx + 3, ty + 2, 6.5, 6.5), ramp = "belly", seam = false, outline = false }

    if P.frontArm == "head" then arm(5, ty - 3, hands.front) end

    -- mane down the back of the head and neck, then the head, muzzle and forelock
    F.add { shape = K.curve({ hx - 1, hy - 9 }, { hx - 11 - mane * 3, hy - 6 }, { hx - 10 - mane * 6, hy + 8 - mane * 4 }, 3.4, 2.4), ramp = "accent" }
    F.add { shape = K.ellipse(hx, hy, 9.5, 9.5, hr), ramp = "body" }
    F.add { shape = K.ellipse(hx + 8, hy + 1, 6, 5, 0.3 + hr), ramp = "body", seam = false }
    F.add { shape = K.ellipse(hx + 11, hy + 5, 5.5, 4.6, 0.3 + hr), ramp = "cheek" }
    ear(hx + 1, hy - 8, -0.3 - mane)
    F.add { shape = K.ellipse(hx + 3 - mane * 2, hy - 8, 3.6, 2.2, -0.6 - mane * 0.4), ramp = "accent" }

    if P.frontArm == nil or P.frontArm == "front" then arm(5, ty - 3, hands.front) end

    -- face: white blaze down the nose, eye, nostril
    local X, W = pal.outline, pal.white
    F.stamp(hx + 4, hy - 6, { "BB", "BBB", ".BBB", "..BBB", "...BB" }, { B = W })
    local eyes = EYES[P.eyes or "open"]
    local eyeY = hy - 3
    if P.eyes == "happy" then eyeY = eyeY + 1 end
    F.stamp(hx + 1, eyeY, eyes, { X = X, W = W })
    if P.eyes == "fierce" then F.stamp(hx, eyeY - 2, { "XX.", "..X" }, { X = X }) end
    if P.eyes == "sad" then F.stamp(hx, eyeY - 1, { "..X", "XX." }, { X = X }) end
    F.stamp(hx - 3, hy + 2, { "CC" }, { C = r.cheek[2] })
    F.stamp(hx + 14, hy + 3, { "D", "D" }, { D = r.dark[2] })
    if P.mouth then F.stamp(hx + 10, hy + 8, MOUTHS[P.mouth], { X = X, R = r.cheek[3] }) end

    for _, name in ipairs(P.fx or {}) do (FX[name] or error("unknown fx " .. name))(F, pal) end
  end

  -- ---------------------------------------------------------------- animations

  -- gallop: long strides, mane and tail streaming
  local function run(i)
    local a = (i - 1) / 6 * 2 * math.pi
    local function foot(base, ph)
      return { base + 6 * math.sin(a + ph), -4 * math.max(0, math.cos(a + ph)) }
    end
    local swing = 5 * math.sin(a)
    return {
      ms = 80,
      rot = 0.14,
      pivot = { 0, -10 },
      bob = -math.abs(math.sin(a)) * 2 + 1,
      feet = { back = foot(-5, math.pi), front = foot(6, 0) },
      hands = { back = { -2 + swing * 0.6, 6 }, front = { 3 - swing, 6 } },
      tail = 0.7 + 0.2 * math.sin(a),
      mane = 0.5 + 0.2 * math.sin(a),
      head = { 1, 0 },
      fx = (i == 1 or i == 4) and { "dust-back" } or nil,
    }
  end

  local LIFT = { back = { -5, -3 }, front = { 6, -3 } }

  M.tags = {
    idle = {
      { ms = 240 },
      { ms = 240, bob = 1, tail = 0.1, hands = { front = { 3, 6 } } },
      { ms = 200, bob = 1, tail = 0.2, head = { 0, 1 }, headRot = 0.06, hands = { front = { 3, 6 } } },
      { ms = 160, eyes = "closed", tail = 0.1 },
    },
    run = { run(1), run(2), run(3), run(4), run(5), run(6) },
    jump = {
      { ms = 100, sx = 0.93, sy = 1.07, feet = { back = { -5, 1 }, front = { 5, 1 } },
        hands = { back = { -7, -14 }, front = { 12, -14 } }, frontArm = "head", tail = -0.4, mane = 0.6 },
      { ms = 100, feet = LIFT, hands = { back = { -8, -3 }, front = { 9, -4 } }, mouth = "open", tail = 0.4, mane = 0.3 },
      { ms = 100, sx = 0.97, sy = 1.03, feet = { back = { -7, 1 }, front = { 8, 1 } },
        hands = { back = { -7, -10 }, front = { 11, -9 } }, frontArm = "head", tail = 0.8, mane = 0.1 },
    },
    spike = {
      { ms = 70, rot = -0.2, pivot = { 0, -18 }, feet = LIFT, hands = { back = { -2, 7 }, front = { -8, -12 } },
        frontArm = "behind", eyes = "fierce", tail = 0.5 },
      { ms = 60, rot = 0.3, pivot = { 0, -18 }, feet = LIFT, hands = { back = { -6, 3 }, front = { 11, -21 } },
        frontArm = "head", eyes = "fierce", mouth = "open", fx = { "swoosh" }, tail = 1, mane = 0.8 },
      { ms = 80, rot = 0.24, pivot = { 0, -18 }, feet = LIFT, hands = { back = { -5, 5 }, front = { 10, 3 } },
        eyes = "fierce", mouth = "open", fx = { "swoosh-fade" }, tail = 0.8, mane = 0.6 },
      { ms = 120, rot = 0.08, pivot = { 0, -18 }, feet = LIFT, hands = { front = { 6, 5 } }, tail = 0.4, mane = 0.2 },
    },
    ["dive-forward"] = {
      { ms = 80, rot = 0.65, pivot = { 0, -10 }, dx = -6, dy = 2, feet = { back = { -7, 0 }, front = { 3, -2 } },
        hands = { back = { 5, -10 }, front = { 7, -10 } }, eyes = "fierce", tail = 1, mane = 0.8 },
      { ms = 110, rot = 1.2, pivot = { 0, -10 }, dx = -9, dy = 5, feet = { back = { -7, -1 }, front = { -2, -2 } },
        hands = { back = { 5, -11 }, front = { 7, -12 } }, eyes = "fierce", mouth = "open", tail = 1, mane = 1, fx = { "dust-front" } },
      { ms = 140, rot = 1.22, pivot = { 0, -10 }, dx = -8, dy = 5, feet = { back = { -7, -1 }, front = { -2, -2 } },
        hands = { back = { 5, -11 }, front = { 7, -12 } }, eyes = "closed", tail = 0.7, mane = 0.7, fx = { "dust-front" } },
    },
    ["dive-back"] = {
      { ms = 80, rot = -0.45, pivot = { 0, -10 }, dx = 6, dy = 3, feet = { back = { -4, 0 }, front = { 8, -3 } },
        hands = { back = { 2, -11 }, front = { 7, -11 } }, eyes = "fierce", tail = -0.6 },
      { ms = 110, rot = -1.1, pivot = { 0, -10 }, dx = 9, dy = 5, feet = { back = { -3, -2 }, front = { 9, -4 } },
        hands = { back = { 6, -10 }, front = { 10, -8 } }, eyes = "fierce", mouth = "open", tail = -1, fx = { "dust-back" } },
      { ms = 140, rot = -1.13, pivot = { 0, -10 }, dx = 9, dy = 5, feet = { back = { -3, -2 }, front = { 9, -4 } },
        hands = { back = { 6, -10 }, front = { 10, -8 } }, eyes = "closed", tail = -1 },
    },
    skill = {
      -- Blazing dash: crouch low and snort, weight on the back legs ...
      { ms = 100, sx = 1.12, sy = 0.88, bob = 1, rot = 0.12, pivot = { 0, -6 }, feet = { back = { -8, 0 }, front = { 7, 0 } },
        hands = { back = { -4, 4 }, front = { 5, 5 } }, eyes = "fierce", tail = 0.6, mane = 0.3, fx = { "snort", "glow" } },
      -- ... rear up, front hooves high ...
      { ms = 100, rot = -0.45, pivot = { -6, 0 }, feet = { back = { -6, 0 }, front = { 9, -12 } },
        hands = { back = { 2, -16 }, front = { 12, -17 } }, frontArm = "head", eyes = "fierce", mouth = "open", tail = -0.3,
        mane = 0.6, fx = { "glow", "dust-back" } },
      -- ... and launch forward in a blaze
      { ms = 120, sx = 1.1, sy = 0.92, rot = 0.42, pivot = { 0, -10 }, dx = 3, feet = { back = { -10, 0 }, front = { 6, -4 } },
        hands = { back = { 5, -6 }, front = { 9, -7 } }, eyes = "fierce", mouth = "open", tail = 1, mane = 1, fx = { "blaze", "dust-big" } },
    },
    win = {
      { ms = 160, hands = { back = { -7, -14 }, front = { 12, -14 } }, frontArm = "head", eyes = "happy", mouth = "open", tail = 0.5, fx = { "stars" } },
      -- a happy little rear
      { ms = 160, rot = -0.2, pivot = { -4, -2 }, feet = { front = { 8, -6 } }, hands = { back = { -8, -16 }, front = { 13, -16 } },
        frontArm = "head", eyes = "happy", mouth = "open", tail = 0.2, mane = 0.4 },
      { ms = 160, rot = -0.12, pivot = { -4, -2 }, feet = { front = { 8, -4 } }, hands = { back = { -8, -15 }, front = { 13, -15 } },
        frontArm = "head", eyes = "happy", mouth = "open", tail = 0.4, mane = 0.3, fx = { "stars" } },
      { ms = 160, sx = 1.06, sy = 0.94, hands = { back = { -7, -12 }, front = { 12, -11 } }, frontArm = "head", eyes = "happy", mouth = "smile", tail = 0.6 },
    },
    lose = {
      { ms = 300, bob = 1, head = { 1, 3 }, headRot = 0.15, rot = 0.05, pivot = { 0, -8 }, hands = { back = { -1, 8 }, front = { 2, 8 } },
        eyes = "sad", mouth = "frown", tail = -1, fx = { "sweat" } },
      { ms = 300, bob = 1, head = { 1, 4 }, headRot = 0.18, rot = 0.06, pivot = { 0, -8 }, hands = { back = { -1, 8 }, front = { 2, 8 } },
        eyes = "sad", mouth = "frown", tail = -1 },
      { ms = 400, bob = 2, sx = 1.03, sy = 0.97, head = { 1, 4 }, headRot = 0.18, rot = 0.06, pivot = { 0, -8 },
        hands = { back = { -1, 8 }, front = { 2, 8 } }, eyes = "closed", mouth = "frown", tail = -1 },
    },
  }

  return M
end
