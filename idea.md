# Zodiac Volley — Game Idea

> Working title. A 2D arcade volleyball game in the style of Pikachu Volleyball (1997),
> starring the 12 animals of the Chinese zodiac, each with its own stats and special skill.

Status: **brainstorm / draft** — everything here is open to change.

---

## 1. Core concept

- Same core gameplay as Pikachu Volleyball: 1v1, side view, one net, ball must land on the opponent's side.
- Move, jump, spike (hit in the air), dive (hit on the ground while moving).
- First to 15 points wins.
- Each character has **different stats** (speed, power, size) and **one special skill** on a cooldown.
- Powers are occasional big moments; the game should still be volleyball first.

## 2. Skill system: cooldowns

Decision: **cooldown-based** (not a meter), because cooldowns are easy to balance by
raising or lowering one number.

Rules:

- Cooldown only ticks during live play (paused during point celebrations / menus).
- Each character starts a match with the cooldown **half charged**.
- A cooldown ring around the portrait in the score display shows when a skill is ready, for both players.
- Some skills only work with the ball on the caster's side (Rat). While such a skill is
  charged but the ball is on the other side, its ring is grey.
- An armed skill (Rat's trick) waiting for its moment shows ARMED by the ring.
- Every skill has a short **wind-up** (~0.3s animation + sound) so the opponent can see it coming.
- Skills that affect the opponent should be **visible and dodgeable** where possible.

Target pacing: rallies last ~5–15s, so cooldowns of 15–30s ≈ one use every 2–3 points.

## 3. Character stats

Three stats, each rated **1–5**, with a **budget of 9 points** per character.

| Stat      | Effect                                                                              |
| --------- | ----------------------------------------------------------------------------------- |
| **Speed** | Running speed                                                                       |
| **Power** | How hard spikes and bumps send the ball                                             |
| **Size**  | Bigger body and hitbox (easier to receive), but **lower jump**. Small = higher jump |

Jump height is derived from Size, so there's no fourth stat.

Prototype formulas (in `STAT` in `prototype/zodiac-volley.html`):

| Stat  | Formula                                      | 1 → 5               |
| ----- | -------------------------------------------- | ------------------- |
| Speed | `4 + speed × 0.8` px/frame                   | 4.8 → 8.0           |
| Power | `0.85 + power × 0.075` ball-speed multiplier | 0.93 → 1.23         |
| Size  | hitbox radius `28 + size × 4` px             | 32 → 48             |
| Jump  | `−(17.2 − size × 0.7)` launch speed          | small jumps highest |

## 4. Roster

| Animal     | Speed | Power | Size | Feel                     | Skill           | Cooldown |
| ---------- | ----- | ----- | ---- | ------------------------ | --------------- | -------- |
| 🐀 Rat     | 5     | 3     | 1    | Tiny, quick, high jumper | Decoy Split     | 20s      |
| 🐂 Ox      | 1     | 3     | 5    | Slow wall                | Plow the Field  | 30s      |
| 🐅 Tiger   | 2     | 4     | 3    | Heavy hitter             | Terrifying Roar | 18s      |
| 🐇 Rabbit  | 4     | 3     | 2    | Jumper                   | Moon Leap       | 18s      |
| 🐉 Dragon  | 3     | 3     | 3    | All-rounder              | Storm Wind      | 22s      |
| 🐍 Snake   | 4     | 2     | 3    | Slippery                 | Stone Gaze      | 25s      |
| 🐎 Horse   | 5     | 2     | 2    | Fastest runner           | Show Jump       | 20s      |
| 🐐 Goat    | 2     | 3     | 4    | Defender                 | Mountain        | 20s      |
| 🐒 Monkey  | 4     | 2     | 3    | Agile trickster          | Hair Clone      | 25s      |
| 🐓 Rooster | 3     | 4     | 2    | Aggressive               | Rooster's Perch | 22s      |
| 🐕 Dog     | 3     | 2     | 4    | Reliable receiver        | Fetch!          | 20s      |
| 🐖 Pig     | 2     | 2     | 5    | Big and muddy            | Mud Bath        | 25s      |

All numbers are starting guesses for playtesting.

## 5. Skills in detail

Skill types: **Ball** (changes the ball), **Self** (boosts you), **Disrupt** (affects the opponent), **Wildcard**.

### 🐀 Rat — Decoy Split (Ball)

With the ball on its side, the Rat casts a sly trick (~0.3s wind-up) that **arms** the skill. The
next time the ball crosses the net toward the opponent, however many touches later, it splits
into two balls.

- The two balls fly apart from one puff of smoke: one longer and higher, one shorter and lower.
  Which one is real is a coin flip (match RNG).
- They look and sound exactly the same, online too. The opponent has to guess.
- Only the real ball can score. The fake pops when anyone touches it or when it lands, and as
  soon as the real ball is touched or lands.
- If the rally ends before the ball crosses, the trick is used up (no refund).
- Only usable while the ball is on the Rat's side (the ring is grey otherwise).
- The CPU can't tell them apart either: it guesses once per split.
- Replaces the first idea, Decoy (the ball splits into copies for 1.5s, any time).
  _Folklore:_ the trickster who won the Great Race by riding on the Ox.

### 🐂 Ox — Plow the Field (Disrupt)

The Ox stomps and the net slides **toward the Ox**: the court becomes **¼ (Ox) / ¾ (opponent)** for ~4s, then slides back.
The Ox only has a small area to defend, while the opponent must cover three times as much ground.

- Net moves over ~0.4s, not instantly.
- The Ox is pushed back toward its baseline as its court shrinks; nobody is ever trapped on the wrong side.
- If the ball is over the moving net, it's pushed along so it never gets stuck.
- One of the strongest skills → longest cooldown, short duration.
  _Folklore:_ the ox plows the fields.

### 🐅 Tiger — Terrifying Roar (Disrupt)

The Tiger roars and a shockwave rolls across the court. Whoever it catches panics: left and
right swap for 2s.

- Any time in a rally, with the ball on either side. A short roar first (15 frames, 0.25s), with
  a big roar sound and screen shake: the tell.
- The shockwave starts at the Tiger and rolls along the ground, through the net and across the
  opponent's half (22 px/frame: the whole court in about 0.6s), drawn as a ripple of sand.
- When it reaches the opponent, whatever they're doing, they panic for 2s of play: **left and right are
  swapped**, and they run at 0.6× speed in little scared steps (fur on end, a sweat drop, a
  shiver). Jump, bump, spike and dive still work (a dive goes the swapped way). One hit per roar.
- It can't be dodged: jumping, diving or falling, it still hits. A Rooster on its perch panics
  too and stays panicked through the hop down for what's left of the 2s. A Monkey's tower
  stands on the Monkey: the whole tower panics.
- Works on a petrified player, on a Goat's raised floor and on an Ox's plowed court alike.
- The 18s cooldown starts at the cast. The wave and the panic end with the rally.
- Replaces Tiger Claw (a heavier spike that knocked the receiver back), which felt useless.
  _Folklore:_ the tiger's roar, king of the beasts.

### 🐇 Rabbit — Moon Leap (Self)

For 8s the Rabbit jumps higher and spikes heavier: faster, and the higher above the net, the
steeper.

- Jumps take off 1.2× faster at normal gravity (~240 px instead of ~166), so they're higher
  without floating.
- Spikes: ×1.25 speed and extra drop, which grows with height above the net up to a cap.
- Usable on the ground or in the air. Activating doesn't jump by itself.
- The 8s count only during live play, and the buff carries over to the next rally: a point
  doesn't end it. The 18s cooldown starts when it ends.
- Tried and dropped: the first version (one floaty super jump: height didn't change the spike,
  and CPU matches showed it was worth less than no skill), and a double jump with a sideways hop.
  _Folklore:_ the Jade Rabbit on the moon.

### 🐉 Dragon — Storm Wind (Ball)

A gust curves the ball sideways for 4s (0.16 px/frame² push).
_Folklore:_ the dragon controls wind and rain.

### 🐍 Snake — Stone Gaze (Disrupt)

The Snake glares and the opponent is **instantly** petrified for 1s (no projectile, can't be dodged).

- A glare flash connects the Snake to the target so it's clear what happened.
- Because it can't be dodged, balance it with the duration and the 25s cooldown.
- A full 1s freeze was judged too strong (a spike crosses the court in under a second).
- Possible extra limit: only usable while the ball is on the Snake's side.

### 🐎 Horse — Show Jump (Field)

The Horse neighs and stamps (~0.3s wind-up), then a **show-jumping fence** drops onto the
opponent's court with a thud: two striped wing stands with red-and-white poles across them.

- It lands in the middle of the opponent's half, on their floor, so it follows a net moved by
  Plow and a floor raised by Mountain.
- About ⅔ of a normal jump high (96px). Fixed: it never gets lower, so even the Ox clears it.
- **Players:** the fence is solid. The opponent can't run through it and has to **jump over
  it**: feet above the top pole clear it. Running or a mistimed jump into it bonks and stops
  them (a dive ends too); landing on top slides them off to one side.
- **Ball:** a ball that hits the fence bounces off it, off the top pole or the stands, and play
  goes on.
- Lasts 5s of live play and ends early when the rally ends. Castable any time in live play,
  ball on either side. The 20s cooldown is held while the fence stands.
- Feel: a thud and a sand cloud when it lands, a bonk and a wobble when a player or the ball
  hits it, a poof when it goes.
- Replaces Blazing Dash (a straight-line dash to a spike point), which before it replaced the
  first idea, Gallop (double running speed for 3s).
  _Folklore:_ the horse's speed and spirit; show jumping is its sport.

### 🐐 Goat — Mountain (Field)

The Goat stomps (~0.3s wind-up) and its whole side heaves up into a flat mountain top, 30% of
the net height higher (45px). The net top rises by the same 45px, so the net is as tall as
ever for the Goat, but the opponent, still on the low sand, has to hit higher to get the ball
over.

- Rises over ~0.3s, stays up for 5s, then sinks back over ~0.3s. It ends with the rally.
- A Goat standing on it is carried up; a Goat in the air lands on the new, higher floor.
- The ball lands and scores on the raised floor on the Goat's side.
- Usable with the ball on either side, so its ring is never grey.
- Replaces the first idea, Mountain Wall (only the net rises, for 3s).
  _Folklore:_ the mountain climber.

### 🐒 Monkey — Hair Clone (Self)

Two clones pop up and stand on the Monkey's head, one on the other, for 6s: a monkey tower whose
top reaches the net, so the Monkey can spike without jumping.

- Cast it any time in a rally: on the ground or in the air, with the ball on either side, so its
  ring is never grey. Cast in the air, the tower forms above the Monkey and falls with it.
- The Monkey is the base; clone 1 stands on its head and clone 2 on clone 1's head (feet on the
  hitbox top of the body below). With the Monkey's size the top clone's feet are about 160 px up,
  at about net-top height. The clones rise into place in a puff of smoke over 12 frames, and
  nobody in the tower can touch the ball meanwhile.
- Left and right walk the whole tower as one at 60% of the Monkey's run speed. It stays in the
  Monkey's half (net and wall) and stands on whatever floor is there (an Ox's Plow, a Goat's
  Mountain). No dive while stacked.
- Hit makes the top clone spike any ball within its reach, on the Monkey's side or above the net,
  aimed with the held direction, with the Monkey's power: no jump needed. Jump makes the Monkey
  jump as usual with both clones riding on its head, so the whole tower goes up and lands
  together; hit in the air spikes with the top clone from much higher. In the air the tower keeps
  its slower walk and stays in the Monkey's half; no dive. The top clone never jumps on its own.
- The Monkey and the middle clone bump balls that reach them. Every touch is the Monkey's; if
  several bodies could touch the ball on the same frame, the highest one takes it, and a touch by
  any of them makes all of them wait before the next one.
- It lasts 6s (360 frames) of live play from the cast, then both clones vanish in a puff and the
  Monkey plays on (if it was mid-jump, it just falls as usual). It also ends at once when the rally ends. The 25s cooldown waits
  while the tower is up and starts when it ends.
- Stone Gaze on the Monkey freezes the whole tower, in the air too (its 6s keep running). Storm Wind only pushes
  the ball, as always. Opponents can only reach the tower through the ball.
- The clones are drawn as the Monkey, see-through with a pale halo. The Monkey and the middle
  clone brace, arms up holding the feet above; the top clone plays its normal frames.
- Replaces the first version, a mirrored double running the other way across the Monkey's half.
  _Folklore:_ Sun Wukong's hair clones.

### 🐓 Rooster — Rooster's Perch (Self)

The Rooster flaps up onto a nest on the net post (~0.3s) and stands in it for 6s, where it can
play any ball that comes near, on either side.

- Only from the floor, during a rally, with the ball on either side.
- On the way up it can't touch the ball, and nothing can touch it.
- The nest is 20px tall and counts as part of the net while the Rooster stands in it: the net is
  20px taller, the ball bounces off the nest like the net, and nobody crosses it. It's there from
  landing until the hop down starts (or the rally ends).
- On the post: feet on the nest, body over the net. It moves with the net (an Ox's Plow, a
  Goat's Mountain). Left and right do nothing; the jump is its normal one and lands back on the
  post. No double jump, no steering in the air.
- It can bump and spike any ball it touches on either side of the net, aimed as usual. A touch
  from the post is a normal touch for its team.
- The 6s count only in live play. There is no early cancel. When they run out, it hops down
  to its own side, about 60px from the net, and can't act until it lands. The 22s cooldown
  starts then.
- Stone Gaze freezes it on the post (the 6s keep running; it hops down once free). Storm Wind
  doesn't push it off. It ends with the rally: the next rally starts with the Rooster in its
  normal spot.
- The risk: its court is empty while it's up there.
- Replaces the first idea, Dawn Crow (a flash hides the ball on the opponent's side for 0.8s).
  _Folklore:_ the rooster crowing from the highest perch at dawn.

### 🐕 Dog — Fetch! (Self)

The Dog catches the next ball **in its mouth**, trots around with it, then spits it over the net.

- Any time in a rally, on the ground or in the air, with the ball on either side: pressing it
  **arms** the catch (the HUD shows ARMED) until it catches or the rally ends.
- Its next touch of the ball on its side is a **catch** (a chomp) instead of a bump or spike: the
  ball stops in its mouth. It counts as the Dog's touch. One catch per cast. Touching a Rat's fake
  ball just pops it, and the Dog stays armed.
- It carries the ball for up to **1.5s** of play: it runs at its normal speed and can't dive, but
  jumps **1.5× as high**, so it can run in to the net and rise above it. Nobody else can touch the
  ball, and it never passes the net (or a Horse's fence): at the net it stays on the Dog's side.
  Stone Gaze freezes it with the ball (the 1.5s keep running); mud slows it and a Horse's fence
  blocks it as usual.
- **Hit** spits it (_ptoo!_) at any time, aimed with the held direction like a spike:
  - **Held toward the net, or Down in the air:** a powered shot at **1.5× a Tiger's spike speed**,
    aimed like a normal spike: Down + toward the net is a steep spike, Down alone steeper, Down +
    away the steepest, and toward the net alone a flat, hard drive. It's aimed, not solved: a bad
    one hits the net or flies into the back wall. From the ground the drive usually hits the net,
    so the Dog wants to jump first.
  - **Nothing held:** a high lob to mid-court. **Held away:** a short dink just over the tape.
    These always clear the net from anywhere on its half, even a Goat's raised net or a net an Ox's
    Plow is sliding (a Plow cast while it flies can still steal it).
  - When the 1.5s run out it spits by itself, a safe solved shot with whatever direction is held
    (toward the net: a deep drive that always clears). After the spit the ball is a normal ball.
- A spit that scores untouched gets a "good boy" heart pop.
- The 20s cooldown is held from arming until the spit.
- Replaces Guardian (automatically saves the next ball that would land on the Dog's side).
  _Folklore:_ the loyal dog that brings back what's thrown.

### 🐖 Pig — Mud Bath (Disrupt)

The Pig belly-flops with a big _SPLOOSH_ and mud splashes over the opponent's whole half. Stuck
in it, they're slow and can't really jump.

- Any time in a rally, on the ground or in the air, with the ball on either side. A short wind-up
  first (18 frames, 0.3s): the Pig rears up with an oink, then flops.
- The mud covers the opponent's half for 4s of play from when it lands (brown goo on their sand,
  mud splats on their feet), then dries and fades. It follows their floor (a Goat's Mountain)
  and their court (wherever an Ox's Plow puts the net). The Pig's own side is never muddy.
- In the mud they **run at 0.75×**, the jump is a tiny **squelch hop** (about 15% of the normal
  height) that can't spike, so a touch in it is a bump: no spikes or blocks above the net. A
  dive is a short **belly-slide** (half the distance). The ball is never touched by the mud.
- Someone in the air when it lands isn't muddy until they come down into it.
- A Rabbit with Moon Leap up bounds over the mud (unaffected). A Monkey's tower can't jump and
  walks at 0.75× its tower speed. A Rooster on its perch is above it; if it hops down while
  the mud is still there, it lands in it. Two Pigs each have their own mud.
- The 25s cooldown is held while the mud is down and starts when it dries. The mud ends with
  the rally.
- Replaces Lucky Feast (borrows a random skill from another animal).
  _Folklore:_ last in the Great Race, because it stopped for a nap in the mud.

## 6. Game modes

- **The Great Race (arcade):** beat all 12 animals in zodiac order; the Jade Emperor is the final boss.
- **Duel:** two players on one keyboard.
- **Year of the \___:** a featured animal per run, or a small bonus for your own birth-year animal.

## 7. Art plan

- Pixel art, made in **Aseprite**, ~64×64 px per frame.
- **Shared chibi body template** for all 12: same proportions and poses; only head, ears, tail and colors change.
- Animations per character, in priority order: idle (2–4), run (4–6), jump (3), spike (3–4), dive (2–3), win/lose (2–4 each), plus a skill animation.
- Rough total: 12 characters × 20–25 frames ≈ 250–300 frames → ship in waves.
- Workflow: Claude scripts the Aseprite setup (palette, tags, layers, rough base frames) and the game's sprite-sheet loader; the artist refines frames by hand.

## 8. Technical notes

- Built on the existing single-file HTML5 canvas prototype (`prototype/pika-volley.html`).
- All characters defined in **one data table** (stats, skill, cooldown, durations) so balancing = editing numbers.
- Sprites loaded from Aseprite sprite-sheet PNG + JSON exports.

## 9. Prototype (first milestone) — built

File: `prototype/zodiac-volley.html`. Placeholder art on a shared chibi template, 4 characters covering the skill types:

- 🐂 **Ox** — Plow the Field
- 🐍 **Snake** — Stone Gaze
- 🐇 **Rabbit** — Moon Leap
- 🐉 **Dragon** — Storm Wind

Done:

1. Character data table (`CHARS`) — stats, skill, cooldown, durations, colors.
2. Speed / power / size wired into the physics.
3. Cooldown system + cooldown ring in the score display.
4. The 4 skills, with a wind-up for Ox (Stone Gaze is instant).
5. Character select screen (1P vs CPU, 2P).
6. CPU uses skills and only spikes when the shot will land in.

Decided along the way:

- **Separate skill key**: P1 `X`, P2 `Right Shift` or `/`.
- Skills can only be used during a live rally (not during the serve countdown).
- Moon Leap is an 8s buff (higher jumps + heavier spikes, steeper from higher up), usable
  anywhere. The first version, a floaty super jump from the ground, was too weak; a double jump
  was tried and dropped.
- The Ox's net moves toward the Ox (see Ox skill above).

Next steps:

- Playtest and tune numbers.
- Real Aseprite art for these 4, then the next wave of animals.

## 10. Production plan: online matchmaking

Goal: build it semi-professionally with online 1v1 matchmaking.

### Stack (recommended)

| Layer           | Choice                                               | Why                                                                                                                    |
| --------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Language        | **TypeScript** everywhere, monorepo                  | Prototype is already JS; client and server share the same game simulation.                                             |
| Client          | **Vite + PixiJS** (or plain canvas)                  | Fast 2D rendering; PixiJS loads Aseprite sprite-sheet exports (PNG + JSON) directly. Phaser is an alternative.         |
| Netcode         | **Rollback** (fighting-game style)                   | Your own input responds instantly; late opponent input rewinds and replays a few frames. Best fit for a fast 1v1 game. |
| Game server     | **Node + Colyseus**                                  | Rooms, matchmaking, reconnects, WebSockets built in. Server relays inputs and can re-simulate to catch cheaters.       |
| Accounts / data | **Postgres via Supabase**                            | Login, profiles, match history, ratings. Add Redis later if the queue grows.                                           |
| Hosting         | **Fly.io or a VPS in Singapore**                     | Close to players; add regions later.                                                                                   |
| Later           | Capacitor (mobile), Tauri/Electron (desktop / Steam) | Wrap the same web game.                                                                                                |

Alternatives considered: **Godot 4** (full engine, rollback needs an add-on, heavier web builds), **Nakama** (all-in-one backend replacing Colyseus + Supabase, more setup), **Unity** (overkill for 2D).

### Determinism requirements (needed for rollback)

- Game logic split from rendering/audio: `step(state, inputP1, inputP2) → state`.
- Seeded RNG instead of `Math.random()` (bump jitter, Lucky Feast).
- Time counted only in frames, never `Date.now()`; keep the fixed 60fps timestep.
- Avoid `Math.sin`/`cos`/etc. in the simulation (or use lookup tables); basic arithmetic is identical across browsers.

### Roadmap

1. Port the prototype to TypeScript, split out the deterministic simulation, add a replay test (same recorded inputs → identical result).
2. Build rollback locally with a fake network (adjustable delay) to tune it without a server.
3. Colyseus server: one room per match, quick-match queue, private room codes.
4. Accounts, rating-based ranked matchmaking, match history.
5. Real Aseprite art and the remaining animals.

Reference: gorisanson's Pikachu Volleyball has an online peer-to-peer version in plain JS, worth reading for how it syncs players.

## 11. Open questions

- Final title?
- Should skills be blockable or counterable by other skills?
- Should the CPU's difficulty scale through the Great Race ladder?
- Mirror match (same animal vs. same animal) allowed?
- Mobile / touch controls?
- Exact stat-to-physics numbers (e.g. Speed 1 = ? px/frame).
