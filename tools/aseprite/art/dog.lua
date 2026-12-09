-- Dog: scripted placeholder art (tools/aseprite/draw-art.sh dog), on the Goat's rig.
-- A tan chibi puppy: round head with long floppy ears, a cream snout with a black button nose,
-- a cream chest, a white-tipped wagging tail and dark paws. Size 4: the body fills the 44 px
-- hitbox. The skill is Fetch!: ears up, tail going, ready to catch; `carry` trots with the mouth
-- open around the ball (the game draws the ball) and the tail wagging.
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
  -- Fetch!: little "!" marks over the head, ears up and ready
  FX.alert = function(F, pal)
    F.stamp(15, 4, { "X", "X", "X", ".", "X" }, { X = pal.glow }, "fx")
    F.stamp(47, 6, { "X", "X", ".", "X" }, { X = pal.glow }, "fx")
  end
  -- speed lines behind a wagging tail
  FX.wag = function(F, pal)
    F.effect(function(plot, S)
      for _, d in ipairs({ { -19, -25 }, { -20, -21 }, { -18, -29 } }) do
        local x, y = S(d[1], d[2])
        plot(x, y, pal.white) plot(x - 1, y, pal.white)
      end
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

    -- a tail that wags: up and swishing (tail 1) or tucked (-1)
    local tailTip = { -16 - tail * 2, ty - 10 - tail * 6 }
    F.add { shape = K.curve({ -11, ty - 3 }, { -15, ty - 5 - tail * 2 }, tailTip, 3, 1.8), ramp = "body" }
    F.add { shape = K.ellipse(tailTip[1], tailTip[2], 2, 2), ramp = "belly", seam = false }

    -- back ear hangs behind the head
    F.add { shape = K.ellipse(hx - 9, hy + 3 - (P.earsUp and 6 or 0), 4, 7.5, P.earsUp and -0.7 or 0.3), ramp = "dark" }

    local function arm(sx, sy, h)
      local ex, ey = sx + h[1], sy + h[2]
      F.add { shape = K.curve({ sx, sy }, { (sx + ex) / 2, (sy + ey) / 2 }, { ex, ey }, 3.3, 3), ramp = "body" }
      F.add { shape = K.ellipse(ex, ey, 3, 3), ramp = "belly" }
    end
    local function leg(hipX, foot)
      local fx, fy = foot[1], foot[2]
      F.add { shape = K.curve({ hipX, ty + 6 }, { (hipX + fx) / 2, (ty + 6 + fy - 3) / 2 }, { fx, fy - 3 }, 4, 3.6), ramp = "body" }
      F.add { shape = K.ellipse(fx + 0.5, fy - 2, 4.4, 2.4), ramp = "belly" }
    end
    arm(-5, ty - 5, hands.back)
    leg(-6, feet.back)
    leg(6, feet.front)
    if P.frontArm == "behind" then arm(6, ty - 4, hands.front) end

    -- torso: tan with a cream chest
    F.add { shape = K.ellipse(tx, ty, 14, 12.5), ramp = "body" }
    F.add { shape = K.ellipse(tx + 4, ty + 1, 7.5, 8.5), ramp = "belly", seam = false, outline = false }

    if P.frontArm == "head" then arm(6, ty - 4, hands.front) end

    -- head, a dark patch over one eye, the snout (open wide around the ball when carrying)
    F.add { shape = K.ellipse(hx, hy, 12, 11, hr), ramp = "body" }
    F.add { shape = K.ellipse(hx - 3, hy - 3, 4.5, 4, 0.2), ramp = "accent", seam = false, outline = false }
    if P.mouth == "chomp" then
      -- jaws wide apart: the ball sits between them, in front of the face
      F.add { shape = K.ellipse(hx + 11, hy - 6, 7, 3.6, -0.5 + hr), ramp = "belly" }
      F.add { shape = K.ellipse(hx + 10, hy + 9, 6, 3, 0.45 + hr), ramp = "belly" }
    else
      F.add { shape = K.ellipse(hx + 9, hy + 3, 7, 5, 0.25 + hr), ramp = "belly" }
    end
    -- front ear flops down beside the face (or perks up)
    F.add { shape = K.ellipse(hx - 6, hy + 4 - (P.earsUp and 7 or 0), 4.2, 8, P.earsUp and -0.5 or 0.15), ramp = "dark" }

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
    if P.mouth == "chomp" then
      -- nose on the upper jaw, a pink tongue on the lower one
      F.stamp(hx + 16, hy - 11, { "XX", "XX" }, { X = X })
      F.stamp(hx + 8, hy + 7, { "RRR" }, { R = r.cheek[2] })
    else
      F.stamp(hx + 13, hy, { "XX", "XX" }, { X = X })
      F.stamp(hx + 4, hy + 4, { "CC" }, { C = r.cheek[1] })
      if P.mouth then F.stamp(hx + 8, hy + 6, MOUTHS[P.mouth], { X = X, R = r.cheek[3] }) end
    end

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
      -- Fetch!: ears up, crouch, tail going ...
      { ms = 100, sx = 1.04, sy = 0.95, bob = 1, earsUp = true, eyes = "happy", mouth = "open", tail = 1, fx = { "alert", "wag" } },
      -- ... a little hop of excitement ...
      { ms = 100, dy = -3, feet = LIFT, earsUp = true, eyes = "open", mouth = "open", tail = 0.6, fx = { "alert" } },
      -- ... and ready, mouth open for the catch
      { ms = 120, earsUp = true, head = { 1, 0 }, eyes = "open", mouth = "chomp", tail = 1, fx = { "wag" } },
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
    -- Fetch!: trotting with the ball in its mouth (the game draws the ball), tail wagging
    carry = {
      { ms = 110, bob = 1, mouth = "chomp", feet = { back = { -9, 0 }, front = { 9, -2 } }, tail = 1, fx = { "wag" } },
      { ms = 110, mouth = "chomp", feet = { back = { -7, -2 }, front = { 7, 0 } }, tail = 0.2 },
      { ms = 110, bob = 1, mouth = "chomp", feet = { back = { -9, -2 }, front = { 9, 0 } }, tail = 1, fx = { "wag" } },
      { ms = 110, mouth = "chomp", feet = { back = { -7, 0 }, front = { 7, -2 } }, tail = 0.2 },
    },
  }

  return M
end
