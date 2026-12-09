# Art Guidelines (`art/`, `tools/aseprite/`)

Pixel art is drawn in Aseprite. The machine-readable spec is
[`tools/aseprite/spec.json`](../../tools/aseprite/spec.json) (frame size, anchor, tags, palette rules) and
[`tools/aseprite/characters.json`](../../tools/aseprite/characters.json) (per-character size and palette).
Scripts and the asset lint read those files. This page explains them. If the two disagree, the JSON wins:
fix this page.

## Workflow

```sh
tools/aseprite/new-character.sh ox      # creates art/characters/ox.aseprite from the spec
tools/aseprite/draw-placeholder.sh ox   # optional: script-drawn placeholder poses to paint over
tools/aseprite/draw-art.sh ox --force   # redraw a character's scripted final art (see below)
# draw in Aseprite: body / details / fx layers, inside the hitbox guide
tools/aseprite/export.sh                # all characters → apps/client/src/assets/sprites/<id>.{png,json}
tools/aseprite/export.sh ox snake       # only these
tools/aseprite/draw-court.sh --force    # redraw the beach court (art/court) and export it
tools/aseprite/export-court.sh          # export art/court/*.aseprite → apps/client/src/assets/court/
tools/aseprite/draw-hud.sh --force      # redraw the HUD pixel font (art/hud/font) and export it
tools/aseprite/export-hud.sh            # export art/hud/*.aseprite → apps/client/src/assets/hud/
tools/aseprite/draw-ui.sh --force       # redraw the menu frames (art/ui) and export them
tools/aseprite/export-ui.sh             # export art/ui/*.aseprite → apps/client/src/assets/ui/*.png
```

- Inspect sprites in the **Sprite Lab**: `pnpm storybook`, then Sprites → Sprite Lab. It uses the game's own loader,
  with controls for animation, playback/frame step, zoom, background, facing and the hitbox overlay.
- While `pnpm dev` (or `pnpm storybook`) runs, saving a `.aseprite` file re-exports it and reloads the game, so `export.sh` is only needed
  without the dev server. Stale exports are refreshed when the dev server starts.
- `.aseprite` sources live in `art/characters/` and are committed. Exports are committed too
  (CI has no Aseprite).
- To add an animal: add an entry to `characters.json` first (id, name, size, palette, optional `frames` per tag),
  then run `new-character.sh`.
- **Art before the sim.** An animal whose art lands before its sim entry gets `"artOnly": true` in
  `characters.json` and its size in `ART_ONLY_SIZES` (`apps/client/src/assets/manifest.ts`). It shows in the
  Sprite Lab with the right hitbox, but matches can't pick it. Remove both when it joins the sim roster: the
  asset lint then checks its size against the sim, and fails if a roster animal keeps the flag.
- **Scripted art.** All animals are drawn by code: `tools/aseprite/art/<id>.lua` describes each frame as
  shaded parts (ellipses and tubes in a small rig), pixel stamps for faces and effects. `art/kit.lua`
  rasterises them with the style rules below (rounded top-left lighting, 1 px outline, seams in the `dark`
  shade). `draw-art.sh <id> --force` rebuilds the `.aseprite` file from it, frame durations included. To change
  that art, edit the module and rerun. Hand edits in Aseprite are fine, but the next `draw-art.sh` run
  replaces them, so stop scripting a character once you start painting it by hand.
- `new-character.sh` refuses to overwrite an existing file. `--force` replaces it **and throws away the drawing**.
- Set `ASEPRITE=/path/to/aseprite` if Aseprite isn't in `/Applications`.

## Court

The beach court is pixel art at the same 2× scale (the 800×500 world is 400×250 art px), drawn by
[`tools/aseprite/art/court.lua`](../../tools/aseprite/art/court.lua) into these files in `art/court/`:

| File       | Size (art px)    | What                                                                        |
| ---------- | ---------------- | --------------------------------------------------------------------------- |
| `backdrop` | 400×250          | Sky, sun, hills, sea and sand (lit band, ripples). Sea y 186, sand y 220    |
| `clouds`   | 48×20, 3 frames  | Big, medium and small cloud. The game drifts them, smaller = slower         |
| `foam`     | 32×3             | One tileable wave line. The game scrolls three rows of it over the sea      |
| `net`      | 9×80             | The pole, anchored at its bottom centre on the sand. It slides with the net |
| `ball`     | 22×22, 12 frames | The ball turned in 30° steps. The game picks the frame from its spin        |
| `shadow`   | 44×10, 21 frames | Ground shadows 4 to 44 px wide in 2 px steps. Picked by size and height     |

Colours are named at the top of `court.lua`. Speckles and bushes use a fixed seed, so redrawing
gives the same image. Like the characters, `draw-court.sh --force` replaces hand edits.

All match text (HUD, popups, the petrify timer) uses a pixel font drawn by
[`tools/aseprite/art/font.lua`](../../tools/aseprite/art/font.lua) into `art/hud/font.aseprite`.
Glyphs are 7 px caps with 2 px descenders, hand-written as `#` rows in that file. The image holds
the white fills on top and the same layout again below with a baked 1 px `#2b2b4a` outline; each
glyph is a slice named by its code point (`U+0041`). The game tints the fills and draws text at 2×
(4× for scores and the big message). A test checks that every match string has its glyphs: add
any new character to `font.lua` and run `draw-hud.sh --force`. The skill rings are drawn in code on
the same art-pixel grid and show the head of the idle sprite (`hudHead` in `character-art.ts`).
`export-hud.sh` also builds the menus' web font, `assets/hud/pixel-font.otf`, from the same export
(`tools/pixel-font`: each pixel becomes a square, 100 units per pixel, so CSS `font-size: 10px` is
1 stage px per pixel).

Menu panels, cards, selection rings, badges, buttons and key caps are 9-slice pixel frames drawn
by [`tools/aseprite/art/ui.lua`](../../tools/aseprite/art/ui.lua) into `art/ui/` and exported as
plain PNGs. `theme.css` names each one (`--frame-card`, `--frame-panel`, …) with its corner size;
if you change a frame's corner in `ui.lua`, change its slice and width there too. The checkbox and
slider thumb are whole images (`--image-*`), not 9-slices.

## Scale and frame

| Rule          | Value                                                                                                                                                                                                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Art scale     | **2×**: 1 art px = 2×2 world px (world is 800×500)                                                                                                                                                                                                                            |
| Frame size    | **64×64** art px = 128×128 world px. Every frame, every animation, no trimming                                                                                                                                                                                                |
| Anchor (feet) | **(32, 60)**: centre-bottom, 4 px of room below for dust. Pixi anchor `(0.5, 0.9375)`                                                                                                                                                                                         |
| Facing        | Draw facing **right** (toward the net for the left-hand player). The renderer mirrors for the right-hand player. Characters always face the net, so direction-dependent animations are named relative to facing (`forward` = toward the net, `back` = away), never left/right |
| Ball (later)  | 24×24 frame, 20 px diameter, anchor at centre                                                                                                                                                                                                                                 |

Never draw sub-pixel detail or scale art inside Aseprite. The 2× happens in the renderer with nearest-neighbour
sampling.

## Hitbox guide

The `guide` layer (magenta, locked, half-transparent) shows the **sim's real collision circle** for this
character. It is never exported.

- Radius in world px = `28 + 4 × size` (from the prototype). In art px: `14 + 2 × size`.

  | Size | Radius (art px) | Diameter (art px) | Animals                      |
  | ---- | --------------- | ----------------- | ---------------------------- |
  | 1    | 16              | 32                | Rat                          |
  | 2    | 18              | 36                | Rabbit, Horse, Rooster       |
  | 3    | 20              | 40                | Snake, Dragon, Tiger, Monkey |
  | 4    | 22              | 44                | Goat, Dog                    |
  | 5    | 24              | 48                | Ox, Pig                      |

- Standing: circle centre is one radius above the feet. **Dive** frames: centre drops to half a radius above the
  feet, so the guide sits lower.
- The **body** should fill the circle. Ears, horns, tails, arms in a spike and effects may stick out, but the
  readable mass must match the circle. Otherwise players see a hit that the sim calls a miss (or the other way round).
- Bigger size stat = visibly bigger animal. Don't let a size-2 character fill a size-5 circle's worth of pixels.
- If a character's size stat changes, regenerate the guide (new file + copy cels over) and check the art still fits.

## Layers

Bottom to top: `body` (silhouette and main colours), `details` (face, markings, outline touches),
`fx` (dust, sweat, wind-up glow), `guide`. Extra layers are fine. Only `guide` is skipped on export.

## Animations (tags)

Tag names are the animation names the client uses. Lowercase, exactly as below. Frame ranges are min–max.
The script creates the default count with default durations. Add frames within the range and adjust timing freely.

| Tag            | Frames | Default ms/frame | Plays | Notes                                                                                     |
| -------------- | ------ | ---------------- | ----- | ----------------------------------------------------------------------------------------- |
| `idle`         | 2–4    | 250              | loop  | breathing, a blink                                                                        |
| `run`          | 4–6    | 100              | loop  |                                                                                           |
| `jump`         | 3      | 100              | once  | rise, apex, fall: the renderer picks the frame from vertical speed                        |
| `spike`        | 3–4    | 70               | once  | big, fast, clearly readable swing                                                         |
| `dive-forward` | 2–3    | 100              | once  | dive toward the net. Body low and long. Uses the dive hitbox                              |
| `dive-back`    | 2–3    | 100              | once  | dive away from the net, still facing it (backward lunge). Uses the dive hitbox            |
| `skill`        | 2–4    | 100              | once  | ~0.3 s wind-up / cast. **Must be readable** so the opponent can react                     |
| `win`          | 2–4    | 200              | loop  |                                                                                           |
| `lose`         | 2–4    | 250              | loop  |                                                                                           |
| `perch`        | 2–4    | 250              | loop  | **Optional**, Rooster only: standing on the net post (perched idle)                       |
| `brace`        | 2–4    | 250              | loop  | **Optional**, Monkey only: lower body of the tower, arms up holding the feet above        |
| `carry`        | 2–4    | 110              | loop  | **Optional**, Dog only: trotting with the ball in its mouth (Fetch!), jaws open around it |

Optional tags (`"optional": true` in `spec.json`) are skill poses only some animals have. `new-character.sh` adds
one only when the animal lists it in its `characters.json` `frames`; the asset lint checks its frame count when it
is there; the client shows its `fallback` animation (`animations.ts`) for sheets without it.

No frames are drawn for **Stone Gaze**. The renderer palette-swaps the character to `stonePalette`.

## Palette

The file is in **indexed colour mode**, so you can only paint with palette colours. That keeps characters consistent
and makes palette swaps possible.

- Index 0: transparent.
- Shared: `outline` `#221c2b`, `white`, `glow` (wind-up / skill fx), `dust` (sand). Plus the magenta guide colour,
  which must never appear on any other layer.
- Character slots, in fixed order: `body`, `belly`, `dark`, `accent`, `cheek`, optional `extra`.
  Each slot is a 3-colour ramp **[light, base, shade]**. Base colours come from the prototype.
- Changing colours: edit `characters.json` (the source of truth), not only the file's palette. The lint compares
  exports to `characters.json`.
- Every slot needs a matching ramp in `stonePalette` (`spec.json`) so Stone Gaze works.

## Style

- 1 px dark outline (`outline` or the character's `dark` shade). No anti-aliasing against transparency.
- Light from the top-left. Shade with the ramp, not by adding new colours.
- Silhouettes first: each animal must be recognisable as a solid black shape at 1×.
- Exaggerate key poses (spike, dive, skill). At 64 px, subtle motion disappears.

## AI-assisted frames

AI tools are fine for rough poses and in-betweens. Before committing:

- Repaint onto the palette (indexed mode will force colours, but check what got remapped).
- Check the silhouette against the hitbox guide.
- Clean stray pixels, doubled outlines and inconsistent proportions between frames.

## Checklist before committing art

- [ ] Every required tag exists, frame counts within range.
- [ ] Body fills the hitbox guide on every frame (dive frames: the dive guide).
- [ ] Only palette colours; nothing drawn on `guide`.
- [ ] Feet on the anchor line in grounded frames.
- [ ] `tools/aseprite/export.sh <id>` run and exports committed with the source.
- [ ] `pnpm lint:assets` passes (tags, frame counts and sizes, palette, no guide pixels).
- [ ] `pnpm test:visual` reviewed: failures should be exactly the frames you changed. Then
      `pnpm test:visual:update` and commit the new baselines with the art.
- [ ] Checked in the Sprite Lab (`pnpm storybook` → Sprites / Sprite Lab): every tag, hitbox overlay on, both facings.
