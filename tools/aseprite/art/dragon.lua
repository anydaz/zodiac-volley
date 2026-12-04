-- Dragon: scripted final art (tools/aseprite/draw-art.sh dragon).
-- A red chibi eastern dragon: round head with a long snout, gold horns swept back, gold
-- whiskers, gold spikes down the back, a yellow plated belly and a spade-tipped tail.
-- Size 3: the body fills the 40 px hitbox.
--
-- Rig space: art px, feet at (0, 0), facing right, y down. Pose fields (all optional):
--   bob          body, arms and head move down (+) or up (-)
--   head         { dx, dy } head offset; headRot tilts it
--   feet         { back = {x, y}, front = {x, y} } foot positions
--   hands        { back = {x, y}, front = {x, y} } relative to the shoulders
--   frontArm     "front" (default), "behind" the torso, or "head" (behind the head)
--   tail         tail swing: -1 (down) .. 1 (up)
--   puff         true = cheeks puffed (Storm Wind inhale)
--   eyes         open | closed | happy | sad | fierce
--   mouth        nil | open | smile | frown | blow
--   fx           list of effect names (see FX)
--   sx sy rot pivot dx dy  whole-frame transform (kit.lua)

return function(K)
  local M = {}

  local FEET = { back = { -6, 0 }, front = { 6, 0 } }
  local HANDS = { back = { -2, 8 }, front = { 3, 8 } }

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
      for _, d in ipairs({ { 54, 60 }, { 57, 58 }, { 59, 60 }, { 61, 57 }, { 56, 61 }, { 60, 59 } }) do plot(d[1], d[2], pal.dust) end
    end)
  end
  FX.swoosh = function(F, pal)
    F.effect(function(plot, S)
      for i = 0, 14 do
        local a = -2.2 + i * 0.13
        local x, y = S(5 + 21 * math.cos(a), -27 + 21 * math.sin(a))
        plot(x, y, pal.white)
        if i % 2 == 0 and i > 2 then plot(x - 1, y + 1, pal.white) end
      end
    end)
  end
  FX["swoosh-fade"] = function(F, pal)
    F.effect(function(plot, S)
      for i = 6, 14, 2 do
        local a = -2.2 + i * 0.13
        local x, y = S(5 + 21 * math.cos(a), -27 + 21 * math.sin(a))
        plot(x, y, pal.white)
      end
    end)
  end
  FX.glow = function(F, pal)
    F.effect(function(plot)
      for _, d in ipairs({ { 8, 18 }, { 57, 16 }, { 5, 38 }, { 60, 40 }, { 14, 6 }, { 50, 5 } }) do sparkle(plot, d[1], d[2], pal.glow) end
    end)
  end
  -- Storm Wind: gusts streaming out of the mouth toward the opponent
  local function gusts(F, pal, reach)
    F.effect(function(plot, S)
      local x0, y0 = S(19, -24)
      x0, y0 = math.floor(x0 + 0.5), math.floor(y0 + 0.5)
      for i, g in ipairs({ { -6, 1 }, { 0, 0 }, { 6, 2 } }) do
        local y = y0 + g[1]
        -- each gust: a dashed streak ending in a small curl, kept inside the frame
        local ex = math.min(60, x0 + g[2] + reach - i * 3)
        for x = x0 + g[2], ex do
          if (x - x0) % 5 ~= 4 then plot(x, y, pal.white) end
        end
        plot(ex + 1, y - 1, pal.white) plot(ex + 2, y - 2, pal.white) plot(ex + 1, y - 3, pal.white)
      end
    end)
  end
  FX.wind = function(F, pal) gusts(F, pal, 7) end
  FX["wind-far"] = function(F, pal) gusts(F, pal, 12) end
  FX.sweat = function(F, pal)
    F.stamp(-10, -44, { ".X.", "XWX", "XWX", ".X." }, { X = pal.outline, W = pal.white }, "fx")
  end
  FX.stars = function(F, pal)
    F.effect(function(plot)
      sparkle(plot, 8, 10, pal.glow)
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
    open = { "XXXXX", "XWDWX", ".XXX." },
    blow = { ".XX.", "XDDX", ".XX." },
    smile = { "X...X", ".XXX." },
    frown = { ".XXX.", "X...X" },
  }

  function M.draw(F, P, pal)
    local r = pal.ramps
    local bob = P.bob or 0
    local feet = with(FEET, P.feet)
    local hands = with(HANDS, P.hands)
    local hx, hy = 4 + (P.head and P.head[1] or 0), -31 + bob + (P.head and P.head[2] or 0)
    local tx, ty = 0, -15 + bob
    local tail = P.tail or 0
    local hr = P.headRot or 0
    local spike = { ramp = "accent" }
    local function spine(x0, y0, x1, y1)
      local s = { shape = K.tube({ { x0, y0, 2.8 }, { x1, y1, 0.7 } }) }
      for k, v in pairs(spike) do s[k] = v end
      F.add(s)
    end

    -- tail with a spade tip
    local tipX, tipY = -23 + tail * 2, -7 - tail * 10
    F.add { shape = K.curve({ -9, ty + 5 }, { -20, ty + 8 - tail * 4 }, { tipX, tipY }, 3.6, 1.6), ramp = "body" }
    F.add { shape = K.ellipse(tipX - 1, tipY - 2, 2.4, 3.4, -0.5 + tail * 0.4), ramp = "accent" }

    -- spikes down the back, horn behind the head
    spine(-9, ty - 6, -15, ty - 9)
    spine(-11, ty, -17, ty - 1)
    spine(-9, ty + 6, -15, ty + 7)
    spine(hx - 10, hy + 1, -12 + hx - 4, hy - 2)
    F.add { shape = K.curve({ hx - 5, hy - 8 }, { hx - 11, hy - 13 }, { hx - 18, hy - 12 }, 2.4, 1), ramp = "accent" }

    local function arm(sx, sy, h)
      local ex, ey = sx + h[1], sy + h[2]
      F.add { shape = K.curve({ sx, sy }, { (sx + ex) / 2, (sy + ey) / 2 }, { ex, ey }, 3.1, 2.7), ramp = "body" }
      F.add { shape = K.ellipse(ex, ey, 2.8, 2.8), ramp = "body" }
    end
    local function leg(hipX, foot)
      local fx, fy = foot[1], foot[2]
      F.add { shape = K.curve({ hipX, ty + 6 }, { (hipX + fx) / 2, (ty + 6 + fy - 3) / 2 }, { fx, fy - 3 }, 3.8, 3.4), ramp = "body" }
      F.add { shape = K.ellipse(fx + 0.5, fy - 2, 4.6, 2.4), ramp = "body" }
    end
    arm(-5, ty - 5, hands.back)
    leg(-5, feet.back)
    leg(5, feet.front)
    if P.frontArm == "behind" then arm(5, ty - 4, hands.front) end

    -- torso, plated belly
    F.add { shape = K.ellipse(tx, ty, 12, 11.5), ramp = "body" }
    F.add { shape = K.ellipse(tx + 3, ty + 1.5, 7.5, 8.5), ramp = "belly", seam = false, outline = false }
    F.stamp(tx, ty - 3, { ".BBBBB" }, { B = r.belly[3] })
    F.stamp(tx - 1, ty + 1, { "BBBBBBB" }, { B = r.belly[3] })
    F.stamp(tx, ty + 5, { ".BBBBB" }, { B = r.belly[3] })

    if P.frontArm == "head" then arm(5, ty - 4, hands.front) end

    -- head, snout, front horn, whisker
    F.add { shape = K.ellipse(hx, hy, 12.5, 10.5, hr), ramp = "body" }
    local puff = P.puff and 1.2 or 0
    F.add { shape = K.ellipse(hx + 10, hy + 4, 7.5 + puff, 4.3 + puff, hr + 0.05), ramp = "body" }
    F.add { shape = K.curve({ hx + 1, hy - 9 }, { hx - 3, hy - 17 }, { hx - 10, hy - 19 }, 2.4, 1), ramp = "accent" }
    F.add { shape = K.curve({ hx + 14, hy + 6 }, { hx + 20, hy + 7 }, { hx + 18, hy + 14 }, 1, 0.8),
      ramp = "accent", outline = false, seam = false, flat = true }

    if P.frontArm == nil or P.frontArm == "front" then arm(5, ty - 4, hands.front) end

    -- face
    local X, W, D = pal.outline, pal.white, r.dark[2]
    local eyes = EYES[P.eyes or "open"]
    local eyeY = hy - 4
    if P.eyes == "happy" then eyeY = eyeY + 1 end
    F.stamp(hx - 3, eyeY, eyes, { X = X, W = W })
    F.stamp(hx + 4, eyeY, eyes, { X = X, W = W })
    if P.eyes == "fierce" then
      F.stamp(hx - 4, eyeY - 2, { "XX.", "..X" }, { X = X })
      F.stamp(hx + 3, eyeY - 2, { "XX.", "..X" }, { X = X })
    end
    F.stamp(hx - 4, hy + 2, { "CC" }, { C = r.cheek[2] })
    F.stamp(hx + 15, hy + 2, { "D" }, { D = D })
    if P.mouth then F.stamp(hx + 10, hy + 6, MOUTHS[P.mouth], { X = X, W = W, D = D }) end

    for _, name in ipairs(P.fx or {}) do (FX[name] or error("unknown fx " .. name))(F, pal) end
  end

  -- ---------------------------------------------------------------- animations

  local function run(i)
    local a = (i - 1) / 6 * 2 * math.pi
    local function foot(base, ph)
      return { base + 5.5 * math.sin(a + ph), -3 * math.max(0, math.cos(a + ph)) }
    end
    local swing = 5 * math.sin(a)
    return {
      ms = 85,
      rot = 0.12,
      pivot = { 0, -10 },
      bob = -math.abs(math.sin(a)) * 2 + 1,
      feet = { back = foot(-6, math.pi), front = foot(6, 0) },
      hands = { back = { -2 + swing * 0.6, 7 }, front = { 3 - swing, 7 } },
      tail = 0.4 + 0.3 * math.sin(a),
      head = { 1, 0 },
      fx = (i == 1 or i == 4) and { "dust-back" } or nil,
    }
  end

  local LIFT = { back = { -6, -4 }, front = { 6, -4 } }

  M.tags = {
    idle = {
      { ms = 240, tail = 0 },
      { ms = 240, tail = 0.25, bob = 1 },
      { ms = 240, tail = 0.35, bob = 1 },
      { ms = 160, tail = 0.1, eyes = "closed" },
    },
    run = { run(1), run(2), run(3), run(4), run(5), run(6) },
    jump = {
      { ms = 100, sx = 0.94, sy = 1.06, feet = { back = { -5, 1 }, front = { 5, 1 } },
        hands = { back = { -9, -18 }, front = { 13, -17 } }, frontArm = "head", tail = -0.6 },
      { ms = 100, feet = LIFT, hands = { back = { -8, -3 }, front = { 10, -4 } }, tail = 0.5, mouth = "smile" },
      { ms = 100, sx = 0.97, sy = 1.03, feet = { back = { -8, 1 }, front = { 8, 1 } },
        hands = { back = { -8, -14 }, front = { 13, -12 } }, frontArm = "head", tail = 0.9 },
    },
    spike = {
      { ms = 70, rot = -0.18, pivot = { 0, -20 }, feet = LIFT, hands = { back = { -2, 8 }, front = { -8, -13 } },
        frontArm = "behind", eyes = "fierce", tail = 0.7 },
      { ms = 60, rot = 0.28, pivot = { 0, -20 }, feet = LIFT, hands = { back = { -6, 3 }, front = { 12, -24 } },
        frontArm = "head", eyes = "fierce", mouth = "open", fx = { "swoosh" }, tail = 1 },
      { ms = 80, rot = 0.22, pivot = { 0, -20 }, feet = LIFT, hands = { back = { -5, 5 }, front = { 11, 3 } },
        eyes = "fierce", mouth = "open", fx = { "swoosh-fade" }, tail = 0.6 },
      { ms = 120, rot = 0.08, pivot = { 0, -20 }, feet = LIFT, hands = { front = { 7, 5 } }, tail = 0.3 },
    },
    ["dive-forward"] = {
      { ms = 80, rot = 0.6, pivot = { 0, -12 }, dx = -7, dy = 2, feet = { back = { -8, 0 }, front = { 4, -2 } },
        hands = { back = { 5, -11 }, front = { 8, -11 } }, eyes = "fierce", tail = 1 },
      { ms = 110, rot = 1.15, pivot = { 0, -12 }, dx = -12, dy = 7, feet = { back = { -8, -1 }, front = { -2, -2 } },
        hands = { back = { 5, -12 }, front = { 8, -13 } }, eyes = "fierce", mouth = "open", tail = 1, fx = { "dust-front" } },
      { ms = 140, rot = 1.17, pivot = { 0, -12 }, dx = -11, dy = 7, feet = { back = { -8, -1 }, front = { -2, -2 } },
        hands = { back = { 5, -12 }, front = { 8, -13 } }, eyes = "closed", tail = 0.6, fx = { "dust-front" } },
    },
    ["dive-back"] = {
      { ms = 80, rot = -0.42, pivot = { 0, -12 }, dx = 7, dy = 4, feet = { back = { -5, 0 }, front = { 9, -3 } },
        hands = { back = { 2, -12 }, front = { 7, -12 } }, eyes = "fierce", tail = -0.6 },
      { ms = 110, rot = -1.1, pivot = { 0, -12 }, dx = 11, dy = 7, feet = { back = { -3, -2 }, front = { 10, -4 } },
        hands = { back = { 6, -11 }, front = { 11, -9 } }, eyes = "fierce", mouth = "open", tail = -1, fx = { "dust-back" } },
      { ms = 140, rot = -1.12, pivot = { 0, -12 }, dx = 11, dy = 7, feet = { back = { -3, -2 }, front = { 10, -4 } },
        hands = { back = { 6, -11 }, front = { 11, -9 } }, eyes = "closed", tail = -1 },
    },
    skill = {
      -- Storm Wind: big breath in ...
      { ms = 100, rot = -0.15, pivot = { 0, -6 }, sy = 1.04, puff = true, hands = { back = { -9, -16 }, front = { 13, -15 } },
        frontArm = "head", eyes = "closed", tail = 1, fx = { "glow" } },
      -- ... and blow
      { ms = 100, rot = 0.14, pivot = { 0, -6 }, hands = { back = { -7, 2 }, front = { 9, -2 } }, eyes = "fierce",
        mouth = "blow", tail = 0.6, fx = { "wind", "glow" } },
      { ms = 120, rot = 0.16, pivot = { 0, -6 }, hands = { back = { -7, 2 }, front = { 9, -2 } }, eyes = "fierce",
        mouth = "blow", tail = 0.5, fx = { "wind-far" } },
    },
    win = {
      { ms = 160, hands = { back = { -9, -17 }, front = { 13, -17 } }, frontArm = "head", eyes = "happy", mouth = "open", tail = 0.6, fx = { "stars" } },
      { ms = 160, dy = -4, feet = LIFT, hands = { back = { -10, -19 }, front = { 14, -19 } }, frontArm = "head", eyes = "happy", mouth = "open", tail = 1 },
      { ms = 160, dy = -2, feet = LIFT, hands = { back = { -10, -18 }, front = { 14, -18 } }, frontArm = "head", eyes = "happy", mouth = "open", tail = 0.8, fx = { "stars" } },
      { ms = 160, sx = 1.05, sy = 0.95, hands = { back = { -9, -15 }, front = { 13, -14 } }, frontArm = "head", eyes = "happy", mouth = "smile", tail = 0.4 },
    },
    lose = {
      { ms = 300, bob = 2, head = { 1, 3 }, headRot = 0.1, rot = 0.06, pivot = { 0, -10 }, hands = { back = { -1, 9 }, front = { 2, 9 } },
        eyes = "sad", mouth = "frown", tail = -1, fx = { "sweat" } },
      { ms = 300, bob = 2, head = { 1, 4 }, headRot = 0.12, rot = 0.07, pivot = { 0, -10 }, hands = { back = { -1, 9 }, front = { 2, 9 } },
        eyes = "sad", mouth = "frown", tail = -0.9 },
      { ms = 400, bob = 3, sx = 1.03, sy = 0.97, head = { 1, 4 }, headRot = 0.12, rot = 0.07, pivot = { 0, -10 },
        hands = { back = { -1, 9 }, front = { 2, 9 } }, eyes = "closed", mouth = "frown", tail = -1 },
    },
  }

  return M
end
