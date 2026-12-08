-- Rooster: scripted placeholder-quality art (tools/aseprite/draw-art.sh rooster).
-- A plump chibi rooster: rusty orange plumage with a cream breast, a red comb and wattle, a
-- yellow beak and legs, and a fan of dark green tail feathers. Size 2: the body fills the 36 px
-- hitbox; comb, tail and wings stick out.
--
-- Rig space: art px, feet at (0, 0), facing right, y down. Pose fields (all optional):
--   bob          body, wings and head move down (+) or up (-)
--   head         { dx, dy } head offset; headRot tilts it
--   feet         { back = {x, y}, front = {x, y} } foot positions
--   wings        { back = {x, y}, front = {x, y} } wing tips relative to the shoulders
--   tail         tail fan: -1 (drooping) .. 1 (raised high)
--   eyes         open | closed | happy | sad | fierce
--   beak         nil | open
--   fx           list of effect names (see FX)
--   sx sy rot pivot dx dy  whole-frame transform (kit.lua)

return function(K)
  local M = {}

  local FEET = { back = { -5, 0 }, front = { 5, 0 } }
  local WINGS = { back = { -9, 4 }, front = { -8, 5 } }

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
  -- Flap lines under the wings as it lifts off
  FX.flap = function(F, pal)
    F.effect(function(plot)
      for _, l in ipairs({ { 14, 50, 6 }, { 44, 50, 6 }, { 18, 55, 4 }, { 42, 55, 4 } }) do
        for x = l[1], l[1] + l[3] do plot(x, l[2], pal.white) end
      end
    end)
  end
  -- Loose feathers drifting down
  FX.feathers = function(F, pal)
    F.effect(function(plot)
      for _, d in ipairs({ { 10, 46 }, { 52, 40 }, { 24, 56 } }) do
        plot(d[1], d[2], pal.white) plot(d[1] + 1, d[2] + 1, pal.white) plot(d[1] + 2, d[2] + 1, pal.dust)
      end
    end)
  end
  -- "Cock-a-doodle!" notes
  FX.crow = function(F, pal)
    F.effect(function(plot, S)
      local x, y = S(18, -34)
      for _, d in ipairs({ { 0, 0 }, { 2, -2 }, { 4, -1 }, { 6, -3 }, { 3, -5 }, { 7, -6 } }) do plot(x + d[1], y + d[2], pal.glow) end
    end)
  end
  FX.sweat = function(F, pal)
    F.stamp(-10, -36, { ".X.", "XWX", "XWX", ".X." }, { X = pal.outline, W = pal.white }, "fx")
  end
  FX.stars = function(F, pal)
    F.effect(function(plot)
      sparkle(plot, 9, 14, pal.glow)
      sparkle(plot, 56, 16, pal.glow)
    end)
  end

  -- ---------------------------------------------------------------- face stamps
  local EYES = {
    open = { "XW", "XX" },
    closed = { "..", "XX" },
    happy = { ".X.", "X.X" },
    sad = { "..", "XX", "XW" },
    fierce = { "XW", "XX" },
  }

  function M.draw(F, P, pal)
    local r = pal.ramps
    local bob = P.bob or 0
    local feet = with(FEET, P.feet)
    local wings = with(WINGS, P.wings)
    local hx, hy = 5 + (P.head and P.head[1] or 0), -27 + bob + (P.head and P.head[2] or 0)
    local tx, ty = 0, -13 + bob
    local hr = P.headRot or 0
    local tail = P.tail or 0

    -- tail fan behind everything: three dark sickle feathers
    for i, f in ipairs({ { -20, -30 }, { -23, -22 }, { -19, -14 } }) do
      local lift = tail * (4 - i)
      F.add { shape = K.curve({ -7, ty - 3 }, { -15, ty - 12 - lift }, { f[1], f[2] + bob - lift * 2 }, 3.2, 1.2), ramp = "dark" }
    end

    local function wing(sx, sy, tip, ramp)
      local ex, ey = sx + tip[1], sy + tip[2]
      F.add { shape = K.curve({ sx, sy }, { (sx + ex) / 2, (sy + ey) / 2 - 2 }, { ex, ey }, 4.2, 1.6), ramp = ramp }
    end
    local function leg(hipX, foot)
      local fx, fy = foot[1], foot[2]
      F.add { shape = K.curve({ hipX, ty + 7 }, { (hipX + fx) / 2, (ty + 7 + fy) / 2 }, { fx, fy - 1.5 }, 1.4, 1.2), ramp = "cheek" }
      F.add { shape = K.ellipse(fx + 1.5, fy - 1, 3.2, 1.4), ramp = "cheek" }
    end
    wing(-3, ty - 4, wings.back, "body")
    leg(-4, feet.back)
    leg(4, feet.front)

    -- plump body and cream breast
    F.add { shape = K.ellipse(tx, ty, 11, 10.5), ramp = "body" }
    F.add { shape = K.ellipse(tx + 5, ty + 1, 6, 7.5), ramp = "belly", seam = false, outline = false }

    -- head: comb on top, then the head, beak and wattle
    for _, c in ipairs({ { -3, -6, 2.4 }, { 0, -8, 2.8 }, { 3, -7, 2.4 } }) do
      F.add { shape = K.ellipse(hx + c[1], hy + c[2], c[3], c[3] + 0.6, hr), ramp = "accent" }
    end
    F.add { shape = K.ellipse(hx, hy, 7.5, 7.5, hr), ramp = "body" }
    local beakOpen = P.beak == "open"
    F.add { shape = K.ellipse(hx + 8, hy + (beakOpen and -1 or 0.5), 4, 2, 0.15 + hr), ramp = "cheek" }
    if beakOpen then F.add { shape = K.ellipse(hx + 7.5, hy + 3, 3.5, 1.6, 0.4 + hr), ramp = "cheek" } end
    F.add { shape = K.ellipse(hx + 5, hy + 6, 2.2, 3, hr), ramp = "accent" }

    wing(2, ty - 4, wings.front, "body")

    -- face: eye and a cheek patch
    local X, W = pal.outline, pal.white
    local eyes = EYES[P.eyes or "open"]
    local eyeY = hy - 3
    if P.eyes == "happy" then eyeY = eyeY + 1 end
    F.stamp(hx + 2, eyeY, eyes, { X = X, W = W })
    if P.eyes == "fierce" then F.stamp(hx + 1, eyeY - 2, { "XX.", "..X" }, { X = X }) end
    if P.eyes == "sad" then F.stamp(hx + 1, eyeY - 1, { "..X", "XX." }, { X = X }) end
    F.stamp(hx - 2, hy + 1, { "CC" }, { C = r.accent[2] })

    for _, name in ipairs(P.fx or {}) do (FX[name] or error("unknown fx " .. name))(F, pal) end
  end

  -- ---------------------------------------------------------------- animations

  -- strut: quick little steps, head bobbing forward
  local function run(i)
    local a = (i - 1) / 6 * 2 * math.pi
    local function foot(base, ph)
      return { base + 5 * math.sin(a + ph), -3 * math.max(0, math.cos(a + ph)) }
    end
    return {
      ms = 90,
      rot = 0.1,
      pivot = { 0, -10 },
      bob = -math.abs(math.sin(a)) * 2 + 1,
      feet = { back = foot(-4, math.pi), front = foot(5, 0) },
      wings = { back = { -9, 2 + math.sin(a) }, front = { -8, 3 - math.sin(a) } },
      head = { 1 + math.sin(a), 0 },
      tail = 0.3,
      fx = (i == 1 or i == 4) and { "dust-back" } or nil,
    }
  end

  local TUCK = { back = { -4, -3 }, front = { 5, -3 } }
  local UP = { back = { -6, -15 }, front = { -4, -16 } }
  local DOWN = { back = { -12, 6 }, front = { -11, 7 } }

  M.tags = {
    idle = {
      { ms = 240 },
      { ms = 240, bob = 1, tail = 0.1 },
      { ms = 200, bob = 1, head = { 1, 1 }, headRot = 0.08, tail = 0.2 },
      { ms = 160, eyes = "closed" },
    },
    run = { run(1), run(2), run(3), run(4), run(5), run(6) },
    jump = {
      { ms = 100, sx = 0.93, sy = 1.07, wings = UP, tail = 0.6 },
      { ms = 100, feet = TUCK, wings = { back = { -12, -4 }, front = { -11, -3 } }, beak = "open", tail = 0.4 },
      { ms = 100, sx = 0.97, sy = 1.03, feet = { back = { -6, 1 }, front = { 7, 1 } }, wings = DOWN, tail = 0 },
    },
    spike = {
      { ms = 70, rot = -0.2, pivot = { 0, -16 }, feet = TUCK, wings = { back = { -8, -12 }, front = { -6, -14 } },
        eyes = "fierce", tail = 0.7 },
      { ms = 60, rot = 0.3, pivot = { 0, -16 }, feet = TUCK, wings = { back = { -10, -6 }, front = { 12, -8 } },
        eyes = "fierce", beak = "open", fx = { "swoosh" }, tail = 1 },
      { ms = 80, rot = 0.24, pivot = { 0, -16 }, feet = TUCK, wings = { back = { -9, 0 }, front = { 11, 4 } },
        eyes = "fierce", beak = "open", fx = { "swoosh-fade" }, tail = 0.8 },
      { ms = 120, rot = 0.08, pivot = { 0, -16 }, feet = TUCK, wings = { front = { 2, 7 } }, tail = 0.4 },
    },
    ["dive-forward"] = {
      { ms = 80, rot = 0.65, pivot = { 0, -10 }, dx = -6, dy = 2, feet = { back = { -7, 0 }, front = { 3, -2 } },
        wings = { back = { -6, -10 }, front = { 6, -8 } }, eyes = "fierce", tail = 1 },
      { ms = 110, rot = 1.2, pivot = { 0, -10 }, dx = -9, dy = 5, feet = { back = { -7, -1 }, front = { -2, -2 } },
        wings = { back = { -4, -12 }, front = { 8, -10 } }, eyes = "fierce", beak = "open", tail = 1, fx = { "dust-front" } },
      { ms = 140, rot = 1.22, pivot = { 0, -10 }, dx = -8, dy = 5, feet = { back = { -7, -1 }, front = { -2, -2 } },
        wings = { back = { -4, -12 }, front = { 8, -10 } }, eyes = "closed", tail = 0.7, fx = { "dust-front", "feathers" } },
    },
    ["dive-back"] = {
      { ms = 80, rot = -0.45, pivot = { 0, -10 }, dx = 6, dy = 3, feet = { back = { -4, 0 }, front = { 8, -3 } },
        wings = { back = { -12, -6 }, front = { -10, -8 } }, eyes = "fierce", tail = -0.6 },
      { ms = 110, rot = -1.1, pivot = { 0, -10 }, dx = 9, dy = 5, feet = { back = { -3, -2 }, front = { 9, -4 } },
        wings = { back = { -12, -10 }, front = { -10, -12 } }, eyes = "fierce", beak = "open", tail = -1, fx = { "dust-back" } },
      { ms = 140, rot = -1.13, pivot = { 0, -10 }, dx = 9, dy = 5, feet = { back = { -3, -2 }, front = { 9, -4 } },
        wings = { back = { -12, -10 }, front = { -10, -12 } }, eyes = "closed", tail = -1, fx = { "feathers" } },
    },
    skill = {
      -- Rooster's Perch: crouch with wings spread ...
      { ms = 100, sx = 1.12, sy = 0.88, bob = 1, feet = { back = { -7, 0 }, front = { 7, 0 } },
        wings = { back = { -14, -2 }, front = { -13, -1 } }, eyes = "fierce", tail = 0.8, fx = { "glow" } },
      -- ... a big flap up ...
      { ms = 100, sx = 0.92, sy = 1.08, feet = TUCK, wings = UP, eyes = "fierce", beak = "open", tail = 1,
        fx = { "glow", "flap" } },
      -- ... and the down stroke that carries it onto the post
      { ms = 120, feet = TUCK, wings = DOWN, eyes = "fierce", tail = 0.6, fx = { "flap", "feathers" } },
    },
    win = {
      { ms = 160, wings = UP, eyes = "happy", beak = "open", tail = 1, fx = { "stars", "crow" } },
      { ms = 160, bob = -1, head = { 1, -2 }, headRot = -0.2, wings = { back = { -7, -13 }, front = { -5, -14 } },
        eyes = "closed", beak = "open", tail = 1, fx = { "crow" } },
      { ms = 160, wings = { back = { -10, -8 }, front = { -9, -9 } }, eyes = "happy", beak = "open", tail = 0.8, fx = { "stars" } },
      { ms = 160, sx = 1.06, sy = 0.94, wings = UP, eyes = "happy", tail = 0.9 },
    },
    lose = {
      { ms = 300, bob = 1, head = { 1, 3 }, headRot = 0.18, rot = 0.05, pivot = { 0, -8 }, wings = { back = { -7, 8 }, front = { -6, 9 } },
        eyes = "sad", tail = -1, fx = { "sweat" } },
      { ms = 300, bob = 1, head = { 1, 4 }, headRot = 0.22, rot = 0.06, pivot = { 0, -8 }, wings = { back = { -7, 8 }, front = { -6, 9 } },
        eyes = "sad", tail = -1 },
      { ms = 400, bob = 2, sx = 1.03, sy = 0.97, head = { 1, 4 }, headRot = 0.22, rot = 0.06, pivot = { 0, -8 },
        wings = { back = { -7, 8 }, front = { -6, 9 } }, eyes = "closed", tail = -1 },
    },
    -- Perched on the net post: feet together, chest out, tail high, a crow now and then
    perch = {
      { ms = 300, feet = { back = { -2, 0 }, front = { 2, 0 } }, wings = { back = { -10, 2 }, front = { -9, 3 } }, tail = 0.8 },
      { ms = 300, bob = -1, feet = { back = { -2, 0 }, front = { 2, 0 } }, wings = { back = { -10, 1 }, front = { -9, 2 } }, tail = 1 },
      { ms = 240, bob = -1, head = { 1, -2 }, headRot = -0.2, feet = { back = { -2, 0 }, front = { 2, 0 } },
        wings = { back = { -11, -3 }, front = { -10, -2 } }, eyes = "closed", beak = "open", tail = 1, fx = { "crow" } },
    },
  }

  return M
end
