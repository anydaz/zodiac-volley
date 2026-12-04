-- Ox: scripted final art (tools/aseprite/draw-art.sh ox).
-- A stocky chibi bull: big head with cream horns and a pink muzzle, short legs with dark
-- hooves, a tufted tail. Size 5: the biggest animal, the body fills the 48 px hitbox.
--
-- Rig space: art px, feet at (0, 0), facing right, y down. Pose fields (all optional):
--   bob          body, arms and head move down (+) or up (-)
--   head         { dx, dy } head offset; headRot tilts it
--   feet         { back = {x, y}, front = {x, y} } hoof positions
--   hands        { back = {x, y}, front = {x, y} } relative to the shoulders
--   frontArm     "front" (default), "behind" the torso, or "head": behind the head (raised arms)
--   tail         tail swing: -1 (down) .. 1 (up)
--   eyes         open | closed | happy | sad | fierce
--   mouth        nil | open | smile | frown
--   fx           list of effect names (see FX)
--   sx sy rot pivot dx dy  whole-frame transform (kit.lua)

return function(K)
  local M = {}

  local FEET = { back = { -8, 0 }, front = { 8, 0 } }
  local HANDS = { back = { -3, 9 }, front = { 4, 9 } }

  local function with(base, over)
    local t = {}
    for k, v in pairs(base) do t[k] = v end
    for k, v in pairs(over or {}) do t[k] = v end
    return t
  end

  -- ---------------------------------------------------------------- effects
  local FX = {}
  FX["dust-back"] = function(F, pal)
    F.effect(function(plot, S)
      local x, y = S(-12, 0)
      for _, d in ipairs({ { 0, -1 }, { -2, -2 }, { -4, 0 }, { -3, -3 }, { -6, -1 } }) do plot(x + d[1], y + d[2], pal.dust) end
    end)
  end
  FX["dust-front"] = function(F, pal)
    F.effect(function(plot)
      for _, d in ipairs({ { 54, 60 }, { 57, 58 }, { 59, 60 }, { 61, 57 }, { 62, 60 }, { 56, 61 }, { 60, 59 } }) do plot(d[1], d[2], pal.dust) end
    end)
  end
  FX.swoosh = function(F, pal)
    -- arc in front of the raised arm
    F.effect(function(plot, S)
      for i = 0, 14 do
        local a = -2.2 + i * 0.13
        local x, y = S(6 + 22 * math.cos(a), -30 + 22 * math.sin(a))
        plot(x, y, pal.white)
        if i % 2 == 0 and i > 2 then plot(x - 1, y + 1, pal.white) end
      end
    end)
  end
  FX["swoosh-fade"] = function(F, pal)
    F.effect(function(plot, S)
      for i = 6, 14, 2 do
        local a = -2.2 + i * 0.13
        local x, y = S(6 + 22 * math.cos(a), -30 + 22 * math.sin(a))
        plot(x, y, pal.white)
      end
    end)
  end
  local function sparkle(plot, x, y, col)
    plot(x, y, col) plot(x - 1, y, col) plot(x + 1, y, col) plot(x, y - 1, col) plot(x, y + 1, col)
  end
  FX.glow = function(F, pal)
    F.effect(function(plot)
      for _, d in ipairs({ { 7, 14 }, { 57, 18 }, { 4, 34 }, { 60, 38 }, { 14, 4 }, { 50, 3 } }) do sparkle(plot, d[1], d[2], pal.glow) end
    end)
  end
  FX.stomp = function(F, pal)
    F.effect(function(plot)
      -- shock rings along the ground and flying dust
      for x = 1, 62 do
        if x < 18 or x > 46 then if x % 2 == 0 then plot(x, 61, pal.glow) end end
      end
      for _, d in ipairs({ { 4, 58 }, { 8, 55 }, { 11, 58 }, { 60, 58 }, { 56, 55 }, { 53, 58 }, { 2, 54 }, { 62, 54 } }) do plot(d[1], d[2], pal.dust) end
      for _, d in ipairs({ { 9, 61 }, { 13, 60 }, { 51, 60 }, { 55, 61 } }) do plot(d[1], d[2], pal.dust) end
    end)
  end
  FX.sweat = function(F, pal)
    F.stamp(-12, -48, { ".X.", "XWX", "XWX", ".X." }, { X = pal.outline, W = pal.white }, "fx")
  end
  FX.hearts = function(F, pal)
    -- win: little stars over the head
    F.effect(function(plot)
      sparkle(plot, 8, 6, pal.glow)
      sparkle(plot, 56, 10, pal.glow)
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
    open = { ".XXX.", "XRRRX", ".XXX." },
    smile = { "X...X", ".XXX." },
    frown = { ".XXX.", "X...X" },
  }

  function M.draw(F, P, pal)
    local r = pal.ramps
    local bob = P.bob or 0
    local feet = with(FEET, P.feet)
    local hands = with(HANDS, P.hands)
    local hx, hy = 4 + (P.head and P.head[1] or 0), -36 + bob + (P.head and P.head[2] or 0)
    local tx, ty = 0, -18 + bob
    local tail = P.tail or 0

    -- tail: from the rump, swinging with `tail`, tufted tip
    local tipX, tipY = -22 + tail * 2, -6 - tail * 9
    F.add { shape = K.curve({ -11, ty + 3 }, { -19, ty + 1 - tail * 4 }, { tipX, tipY }, 1.6, 1.3), ramp = "body" }
    F.add { shape = K.ellipse(tipX, tipY + 1, 2.6, 3.4, tail * 0.6), ramp = "dark" }

    -- back horn and ear sit behind the head
    F.add { shape = K.curve({ hx - 9, hy - 8 }, { hx - 17, hy - 11 }, { hx - 16, hy - 21 }, 3.2, 1.2), ramp = "accent" }
    F.add { shape = K.ellipse(hx - 16, hy - 3, 6, 3, -0.5), ramp = "body" }

    -- back arm and legs, behind the torso
    local function arm(sx, sy, h)
      local ex, ey = sx + h[1], sy + h[2]
      F.add { shape = K.curve({ sx, sy }, { (sx + ex) / 2, (sy + ey) / 2 }, { ex, ey }, 3.8, 3.2), ramp = "body" }
      F.add { shape = K.ellipse(ex, ey, 3.3, 3.3), ramp = "dark" }
    end
    local function leg(hipX, foot)
      local fx, fy = foot[1], foot[2]
      F.add { shape = K.curve({ hipX, ty + 7 }, { (hipX + fx) / 2, (ty + 7 + fy - 3) / 2 }, { fx, fy - 3 }, 4.6, 4.2), ramp = "body" }
      F.add { shape = K.ellipse(fx + 0.5, fy - 2, 5, 2.6), ramp = "dark" }
    end
    arm(-6, ty - 6, hands.back)
    leg(-6, feet.back)
    leg(6, feet.front)
    if P.frontArm == "behind" then arm(6, ty - 5, hands.front) end

    -- torso and belly
    F.add { shape = K.ellipse(tx, ty, 14, 13), ramp = "body" }
    F.add { shape = K.ellipse(tx + 4, ty + 2, 8.5, 9), ramp = "belly", seam = false, outline = false }

    if P.frontArm == "head" then arm(6, ty - 5, hands.front) end

    -- head, muzzle, front horn, tuft
    local hr = P.headRot or 0
    F.add { shape = K.ellipse(hx, hy, 16, 12.5, hr), ramp = "body" }
    F.add { shape = K.ellipse(hx + 9, hy + 4.5, 8.5, 6, hr), ramp = "cheek" }
    F.add { shape = K.curve({ hx + 6, hy - 9 }, { hx + 15, hy - 13 }, { hx + 15, hy - 23 }, 3.2, 1.2), ramp = "accent" }
    F.add { shape = K.ellipse(hx - 1, hy - 11, 5, 2.6, -0.2), ramp = "dark", seam = false }

    if P.frontArm == nil or P.frontArm == "front" then arm(6, ty - 5, hands.front) end

    -- face
    local X, W, D, R = pal.outline, pal.white, r.dark[2], r.cheek[3]
    local eyes = EYES[P.eyes or "open"]
    local eyeY = hy - 4
    if P.eyes == "happy" then eyeY = eyeY + 1 end
    F.stamp(hx - 3, eyeY, eyes, { X = X, W = W })
    F.stamp(hx + 5, eyeY, eyes, { X = X, W = W })
    if P.eyes == "fierce" then
      F.stamp(hx - 4, eyeY - 2, { "XX.", "..X" }, { X = X })
      F.stamp(hx + 4, eyeY - 2, { "XX.", "..X" }, { X = X })
    elseif P.eyes == "sad" then
      F.stamp(hx - 4, eyeY - 1, { "..X", "XX." }, { X = X })
      F.stamp(hx + 4, eyeY - 1, { "..X", "XX." }, { X = X })
    end
    -- nostrils
    F.stamp(hx + 6, hy + 2, { "D", "D" }, { D = D })
    F.stamp(hx + 11, hy + 2, { "D", "D" }, { D = D })
    if P.mouth then F.stamp(hx + 7, hy + 6, MOUTHS[P.mouth], { X = X, R = R }) end

    for _, name in ipairs(P.fx or {}) do (FX[name] or error("unknown fx " .. name))(F, pal) end
  end

  -- ---------------------------------------------------------------- animations

  local function run(i)
    local a = (i - 1) / 6 * 2 * math.pi
    local function foot(base, ph)
      local x = base + 6 * math.sin(a + ph)
      local y = -3.5 * math.max(0, math.cos(a + ph))
      return { x, y }
    end
    local swing = 6 * math.sin(a)
    return {
      ms = 90,
      rot = 0.12,
      pivot = { 0, -10 },
      bob = -math.abs(math.sin(a)) * 2 + 1,
      feet = { back = foot(-7, math.pi), front = foot(7, 0) },
      hands = { back = { -3 + swing * 0.6, 8 }, front = { 4 - swing, 8 } },
      tail = 0.5 + 0.3 * math.sin(a),
      head = { 1, 0 },
      fx = (i == 1 or i == 4) and { "dust-back" } or nil,
    }
  end

  local LIFT = { back = { -7, -4 }, front = { 7, -4 } }

  M.tags = {
    idle = {
      { ms = 240, tail = 0 },
      { ms = 240, tail = 0.2, bob = 1, hands = { front = { 4, 8 } } },
      { ms = 240, tail = 0.3, bob = 1, hands = { front = { 4, 8 } } },
      { ms = 160, tail = 0.1, eyes = "closed" },
    },
    run = { run(1), run(2), run(3), run(4), run(5), run(6) },
    jump = {
      -- rise: stretched, arms up, legs trailing
      { ms = 100, sx = 0.94, sy = 1.06, feet = { back = { -6, 1 }, front = { 6, 1 } },
        hands = { back = { -10, -21 }, front = { 15, -20 } }, frontArm = "head", tail = -0.6 },
      -- apex: spread out, legs tucked
      { ms = 100, feet = LIFT, hands = { back = { -9, -3 }, front = { 11, -4 } }, tail = 0.4, mouth = "smile" },
      -- fall: legs reaching for the ground
      { ms = 100, sx = 0.97, sy = 1.03, feet = { back = { -9, 1 }, front = { 9, 1 } },
        hands = { back = { -9, -12 }, front = { 15, -9 } }, frontArm = "head", tail = 0.8 },
    },
    spike = {
      -- wind-up: lean back, arm cocked behind the head
      { ms = 70, rot = -0.18, pivot = { 0, -24 }, feet = LIFT, hands = { back = { -2, 9 }, front = { -9, -15 } },
        frontArm = "behind", eyes = "fierce", tail = 0.6 },
      -- smash: lunge forward, arm high and in front
      { ms = 60, rot = 0.28, pivot = { 0, -24 }, feet = LIFT, hands = { back = { -7, 4 }, front = { 13, -28 } }, frontArm = "head",
        eyes = "fierce", mouth = "open", fx = { "swoosh" }, tail = 1 },
      -- follow-through
      { ms = 80, rot = 0.22, pivot = { 0, -24 }, feet = LIFT, hands = { back = { -6, 6 }, front = { 12, 3 } },
        eyes = "fierce", mouth = "open", fx = { "swoosh-fade" }, tail = 0.6 },
      { ms = 120, rot = 0.08, pivot = { 0, -24 }, feet = LIFT, hands = { front = { 8, 6 } }, tail = 0.3 },
    },
    ["dive-forward"] = {
      -- launch
      { ms = 80, rot = 0.6, pivot = { 0, -14 }, dx = -9, dy = 3, feet = { back = { -9, 0 }, front = { 5, -2 } },
        hands = { back = { 6, -12 }, front = { 9, -12 } }, eyes = "fierce", tail = 1 },
      -- full stretch along the sand
      { ms = 110, rot = 1.15, pivot = { 0, -14 }, dx = -15, dy = 8, feet = { back = { -9, -1 }, front = { -3, -2 } },
        hands = { back = { 6, -14 }, front = { 9, -15 } }, eyes = "fierce", mouth = "open", tail = 1, fx = { "dust-front" } },
      { ms = 140, rot = 1.17, pivot = { 0, -14 }, dx = -13, dy = 8, feet = { back = { -9, -1 }, front = { -3, -2 } },
        hands = { back = { 6, -14 }, front = { 9, -15 } }, eyes = "closed", tail = 0.6, fx = { "dust-front" } },
    },
    ["dive-back"] = {
      -- push off backwards, arms reaching up for the ball
      { ms = 80, rot = -0.42, pivot = { 0, -14 }, dx = 8, dy = 5, feet = { back = { -6, 0 }, front = { 10, -3 } },
        hands = { back = { 2, -14 }, front = { 8, -14 } }, eyes = "fierce", tail = -0.6 },
      -- flat on the back, arms out toward the net
      { ms = 110, rot = -1.1, pivot = { 0, -14 }, dx = 12, dy = 8, feet = { back = { -4, -2 }, front = { 11, -5 } },
        hands = { back = { 7, -13 }, front = { 12, -10 } }, eyes = "fierce", mouth = "open", tail = -1, fx = { "dust-back" } },
      { ms = 140, rot = -1.12, pivot = { 0, -14 }, dx = 12, dy = 8, feet = { back = { -4, -2 }, front = { 11, -5 } },
        hands = { back = { 7, -13 }, front = { 12, -10 } }, eyes = "closed", tail = -1 },
    },
    skill = {
      -- Plow the Field: rear up on the back leg ...
      { ms = 100, rot = -0.14, pivot = { 0, -6 }, feet = { front = { 11, -9 } },
        hands = { back = { -10, -20 }, front = { 15, -19 } }, frontArm = "head", eyes = "fierce", mouth = "open", tail = 1, fx = { "glow" } },
      { ms = 100, rot = -0.2, pivot = { 0, -6 }, sy = 1.04, feet = { front = { 13, -13 } },
        hands = { back = { -11, -23 }, front = { 16, -22 } }, frontArm = "head", eyes = "fierce", mouth = "open", tail = 1, fx = { "glow" } },
      -- ... and STOMP
      { ms = 120, sx = 1.12, sy = 0.88, bob = 1, feet = { back = { -10, 0 }, front = { 11, 0 } },
        hands = { back = { -9, 5 }, front = { 10, 5 } }, eyes = "fierce", mouth = "open", tail = -0.3, fx = { "stomp", "glow" } },
    },
    win = {
      { ms = 160, hands = { back = { -10, -21 }, front = { 15, -21 } }, frontArm = "head", eyes = "happy", mouth = "open", tail = 0.6, fx = { "hearts" } },
      { ms = 160, dy = -4, feet = LIFT, hands = { back = { -11, -24 }, front = { 16, -24 } }, frontArm = "head", eyes = "happy", mouth = "open", tail = 1 },
      { ms = 160, dy = -2, feet = LIFT, hands = { back = { -11, -23 }, front = { 16, -23 } }, frontArm = "head", eyes = "happy", mouth = "open", tail = 0.8, fx = { "hearts" } },
      { ms = 160, sx = 1.05, sy = 0.95, hands = { back = { -10, -19 }, front = { 15, -18 } }, frontArm = "head", eyes = "happy", mouth = "smile", tail = 0.4 },
    },
    lose = {
      { ms = 300, bob = 2, head = { 1, 3 }, headRot = 0.1, rot = 0.06, pivot = { 0, -10 }, hands = { back = { -2, 10 }, front = { 2, 10 } },
        eyes = "sad", mouth = "frown", tail = -1, fx = { "sweat" } },
      { ms = 300, bob = 2, head = { 1, 4 }, headRot = 0.12, rot = 0.07, pivot = { 0, -10 }, hands = { back = { -2, 10 }, front = { 2, 10 } },
        eyes = "sad", mouth = "frown", tail = -0.9 },
      { ms = 400, bob = 3, sx = 1.03, sy = 0.97, head = { 1, 4 }, headRot = 0.12, rot = 0.07, pivot = { 0, -10 },
        hands = { back = { -2, 10 }, front = { 2, 10 } }, eyes = "closed", mouth = "frown", tail = -1 },
    },
  }

  return M
end
