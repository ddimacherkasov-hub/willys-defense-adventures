# Frame + HUD critic, round 1 (2026-12-14)

Material: `frames/qa/*.png` (1920x1080, 37 staged states), `scratchpad/crit/*.png` (real input, phone viewport
915x412 CSS at 2x = 1830x824), `scratchpad/pt_thr/*.jpg` (bot, 960x540). Crops used for this report are in
`C:\Users\Denys\AppData\Local\Temp\claude\s\083139648675\scratchpad\critic_frames\`.

Coordinates: qa frames in 1920x1080 px; `crit/` in 1830x824 px; `pt_thr/` in 960x540 px.
Phone scale: 1080 view px = 412 CSS px (x0.38), so **11 CSS px of text = about 29 view px**.

Note: the `pt_thr` frames still show the old green dot minimap, so they were captured before the 13z baked minimap.
Minimap notes below use only `qa/` and `crit/`.

---

## 1. Scores

| Axis | Score | Reason |
|---|---|---|
| HUD | 5/10 | The style is consistent, but every raid shows the farm task, the right cluster covers about 30% of the field, labels are 7-9 CSS px on the phone, and THROW collides with its count. |
| World / grounding | 5/10 | The illustrated props are strong, but there are tiled seams on the supermarket lot, magenta key leftovers, lime halos on slabs, the hero stands on van roofs, and dressers are spammed. |
| Effects | 4/10 | Boss telegraphs are flat red rectangles, rings and discs, projectiles are bare code rectangles, loot and acid glows are flat radial blobs, and range markers are thin white rings. |
| Menus | 5/10 | Hero, Backpack and Briefing look shipped. Equipment is pure placeholder, sub-labels are too small, and the world and HUD show through the dim. |
| Maps | 4/10 | Raid fog is near-black (RGB 36,32,28), so the minimap looks broken on arrival. The view ellipse is not clipped to the frame, and lock pins on the county map are plain grey discs. |
| Night | 6/10 | Night is readable and the zombie eyes work. The beam is a hard-edged wedge with no occlusion, lamp glows float above their lanterns, and the dark HUD chips vanish into the night. |
| Overall | 5/10 | It reads as a promising indie build, not a shipped one. The tells are the wrong task text, the broken-looking minimap, magenta specks, seams and programmer-shape telegraphs. |

---

## 2. Top fixes, ranked by impact

### 1. Every raid shows the farm task ("Clear the farm 0/39" / "CLAIM")
- **WHAT:** All raid frames show the task widget at (225-745, 145-210). Examples are `raid_suburb.png` and every `land_*` and `boss_*`.
  On the phone it is at (170-570, 110-160) in `crit/15_suburb_arrive.png`, and in `pt_thr/*` it shows a green "CLAIM" pill.
  Right next to it, CLEARED reads 0/31, so the screen shows two conflicting counters.
- **WHY:** This is the first thing a player reads, and it is wrong. It reads as a bug, not a design choice.
- **CHANGE:** In raids, the widget should show the raid goal (for example "Search the suburb 0/29", or "Find Granny Rose" while a rescue is active). Hide farm tasks there, or show only a small "task ready" dot.
  Look at the task widget drawing in `scene.js` (HUD), which picks the active task without checking the location.

### 2. Minimap fog is near-black and the view ellipse escapes the frame
- **WHAT:** The fog median is RGB (36,32,28), about 13% luminance.
  - `land_gas/supermarket/industrial/school.png` and `boss_*`: the minimap (1450-1810, 25-240) is about 95% black, with only a white dot and an oval.
  - `crit/15_suburb_arrive.png`: about 60% black.
  - The white view ellipse is drawn outside the gold frame: `raid_suburb.png` (1425-1450, 80-180), crop `c_sub_mm.png`, and `boss_down.png` at its right edge.
  - In staged frames the hero dot sits in unrevealed fog.
- **WHY:** A black rectangle with a floating ring reads as "texture failed to load", not as "unexplored".
- **CHANGE:**
  - Fog at about 65-75% opacity, tinted to the parchment or ink colour of the map, with a faint hatch or noise so the undiscovered area reads as "unknown paper". Alternatively, show the baked map desaturated and blurred under the fog.
  - Reveal the ellipse at the hero's position on the first frame of a visit.
  - Clip the view-frame ellipse to the minimap rect (scissor), or draw it as the screen rectangle the 13z design calls "рамка екрана".
  - Code: `scene.js` `drawRaidMap`.

### 3. Magenta chroma-key leftovers inside enclosed holes
- **WHAT:**
  - Shopping-cart bases: `land_supermarket.png` (300-420, 760-920), crop `c_cart.png`, and every cart in `raid_supermarket` and `pt_thr/*supermarket*`.
  - Sandwich board, the triangle between its legs: (10-110, 460-600), crop `c_board.png`.
  - Purple specks also show under some debris props (`land_gas.png` around (1030,340)).
- **WHY:** Magenta in a cel-painted world is the single most "AI asset" tell. It is visible at play zoom.
- **CHANGE:** In `prep.py` keying, also remove magenta-range pixels that are not connected to the border (global hue key plus despill), not only a flood fill from the edges. Re-run prep for all props and check them on a mid-grey contact sheet.

### 4. Supermarket parking lot is a visibly tiled rectangle
- **WHAT:**
  - `land_supermarket.png` (0-1300, 500-1080): horizontal seams every ~95 px. Crack lines cut off at each row and the rows differ in brightness (crop `c_sm_land.png`).
  - `raid_supermarket.png` (1280-1920, 0-420): a hard-edged grey rectangle on grass (crop `c_sm_lot.png`).
  - `pt_thr/L1_supermarket_07_boss.jpg`: a dead-straight vertical edge at x≈648.
  - A dirt path is painted on top of the asphalt at (380-500, 780-1080).
- **WHY:** The repeated tile and the straight cut edge break the hand-painted illusion more than anything else in the raids.
- **CHANGE:**
  - Use a larger lot tile, or randomise its flips and offsets and overlay crack and oil-stain decals across the seams.
  - Give the lot a curb or kerb edge sprite, plus grass tufts overlapping the edge.
  - Never route dirt paths over asphalt: stop them at the curb.
  - Code: the location ground layer and the path generator in the supermarket location data.

### 5. Concrete slab props carry a baked lime-green halo
- **WHAT:** `boss_industrial.png` (1270-1700, 690-870), `rescue_follow.png` (crop `c_slab.png`), `pt_thr/L3_industrial_02_stuck.jpg` and `L1_industrial_05_death.jpg`.
  The slabs sit on grey concrete ground, but each has a bright yellow-green lawn rim with an orange fringe.
- **WHY:** It is a halo or generator artifact, and the rim does not match the ground of the location.
- **CHANGE:** Regenerate the slab set on a neutral background, or key out the green rim and erode the alpha 3-4 px. For industrial, the rim should be dirt or gravel, not lawn.

### 6. Hero walks onto vehicles and stands on van roofs
- **WHAT:**
  - `pt_thr/L1_supermarket_07_boss.jpg` (380-600, 170-360): the hero is on top of a van (crop `t_van.png`).
  - `pt_thr/L3_park_08_end.jpg`: the hero is inside a van.
  - `raid_night.png` (900-1150, 450-590): the hero's feet are on the car hood (crop `c_night_beam.png`).
- **WHY:** This is a depth-sort and footprint mismatch. The vehicle's collision or sort footprint is only its bottom strip, so the hero can enter the upper half of the sprite and is sorted in front of it.
- **CHANGE:**
  - Make the vehicle collision equal its whole ground footprint (the isometric box base).
  - Sort by the front edge of that footprint.
  - Apply the occlusion fade only when the hero is actually behind the vehicle.

### 7. Right-side HUD cluster eats the spawn side of the screen
- **WHAT:**
  - Bandage, medkit and food (each about 120 px) plus helmet, backpack, coins, SWAP, THROW, `>`, RELOAD and FIRE span x 1250-1830 of 1830 on the phone (about 32% of the width). See `crit/15_suburb_arrive.png`.
  - Zombies are hidden behind the helmet and backpack in `raid_suburb.png` (1580-1900, 250-460) and behind the food can in `land_park.png` (1790, 560-650).
  - `boss_park.png`: the clown boss stands right on the bandage button.
- **WHY:** Enemies enter from the right, where the player can't see. §4 asks for 2 quick slots (medkit and food); the build has 3, plus 2 more circles.
- **CHANGE:**
  - Move bandage, medkit and food into one tight arc hugging the FIRE and RELOAD corner (bottom-right).
  - Shrink helmet and backpack to small pills under the coin counter, or into the top bar.
  - Keep the band at y 250-650 on the right edge clear.
  - Code: the HUD layout constants in `scene.js`.

### 8. Phone text is below legibility
Sizes measured on `crit/` at 2x and converted to CSS px:
- SWAP, THROW and RELOAD labels: about 7.5 px (`17_suburb_throw.png`, 1300-1500).
- Hero "per point: …" descriptions: about 9 px (`05_menu_hero.png`, 480-900, 230-670).
- "6 cloth · 3 scrap" on the BIGGER BAG button: about 7 px (`06_menu_bag.png`, 1580-1640, 750).
- "0/3" and "4/6" badges, and NIGHT IN: about 9 px.
- Equipment slot labels (WEAPON, HEAD…): about 8 px.
- **WHY:** Below the 11 px floor that iOS and Material set (checklist item 4).
- **CHANGE:** Set a minimum of 30 view px for every label (≈11.4 CSS px on a 412-px-high phone) and 34 view px for secondary text in menus. Stack the hero descriptions on their own line if needed. Run `SCENE.QA()` HUD overflow after the change.

### 9. THROW label collides with its count, and the `>` cycle button is tiny
- **WHAT:** `crit/17_suburb_throw.png` (1280-1390, 615-640): the "W" of THROW touches the count badge "1". The same happens in every `pt_thr` frame with a throwable.
  The `>` button at (1255-1290, 520-555) is about 45 view px, against the ≥120 view-px rule in §4.
- **CHANGE:** Move the count badge to the top-right of the circle (like the medkit), or put the label inside the circle like SWAP. Make `>` a 100-120 px hit area, even if its visual stays smaller, or merge it with a long-press on THROW.

### 10. Equipment menu is placeholder
- **WHAT:** `crit/07_menu_gear.png`:
  - Grey translucent rounded rects with the world showing through (the dog and "RULE #1" are visible inside the slots).
  - The weapon slot is the word "Pistol" with no icon, and every other slot says "empty".
  - The detail panel is a blank grey slab ("tap an item to see it").
  - All three action buttons are dead-grey.
  - The panel language differs from the cream cards in Hero and Backpack.
- **CHANGE:**
  - Reuse the cream card style from the Backpack menu.
  - Give the slots an opaque backing with a faint silhouette icon (helmet, boot, amulet) when empty and the item icon when filled; the pistol icon already exists in the HUD and briefing.
  - Hide the detail panel until something is selected, or show the equipped weapon's stats by default.
  - Show the disabled buttons as clearly inactive outlines, not as the same grey slab.

### 11. Boss telegraphs and projectiles are programmer shapes
- **WHAT:**
  - Charge lanes are flat translucent red rectangles with a single hard red edge: `boss_suburb.png` (410-700, 280-410), `boss_gas.png` (1220-1600, 270-330) and `boss_supermarket.png`.
  - Slam AoE is an orange disc plus flat red rings: `boss_school.png` (800-1290, 340-780) and `boss_industrial.png` (crop `c_boss_ind.png`).
  - Projectiles are bare code rectangles with no outline:
    - a red rect with a white square at `boss_suburb.png` (800-840, 290-315), crop `c_redrect1.png`;
    - a brick-red rect with a dark bar at `boss_industrial.png` (925-965, 420-470), crop `c_redrect2.png`.
- **WHY:** These fail checklist items 3 and 11, and they are the most-watched pixels in a boss fight.
- **CHANGE:**
  - Lanes as a dashed or chevron decal that fills from the boss toward the end over the wind-up, with a dark ink edge.
  - AoE as a cracked-ground ring that fills inward, pulses on the last 0.3 s, and is occluded by buildings.
  - Projectiles as real sprites (brick, spatula, tyre) with the same outline as the props, a spin and a contact shadow.

### 12. County map: locked locations are plain grey discs
- **WHAT:** `map_locks.png`, for example the supermarket at (1200-1260, 460-520) (crop `c_pin2.png`), plus the same on the gas station, industrial zone, funfair and school. In `brief_*` the chosen location is hidden under the panel and not highlighted.
- **CHANGE:** Use a padlock badge icon in the map's ink style for locked locations, and a coloured pin for open ones. In the briefing, slide the panel to the side opposite the chosen location and pulse that pin.

### 13. Repetitive dressing and the same start template in every raid
- **WHAT:**
  - Chests of drawers everywhere: 5 in `land_gas.png`, 3 in `land_school.png`, and 2 each on the supermarket lot, the industrial slab and the suburb lawn.
  - `raid_suburb`, `raid_supermarket`, `raid_school` and `raid_industrial` all open with the truck at about (600,280) on a dirt blob, a horizontal road at y 450-800, and a big tree at about (550,700).
- **WHY:** On the second raid the player sees "the same map with a new tint".
- **CHANGE:** Give each location its own container and prop pool:
  - gas: oil drums, tyre stacks, pumps, ice chest;
  - supermarket: pallets, carts, vending machines;
  - school: lockers, desks, bleachers;
  - industrial: crates, cable spools, forklift.
  Vary the truck's landing spot and the road angle per location.

### 14. Night lights: lamp glow floats above the lantern, and the beam has no edges or occlusion
- **WHAT:**
  - `raid_night.png`: the glow is centred at about (790,160), but the lantern hangs at (820,240) (crop `c_lamp.png`). The lantern glass is not emissive, and the second post at (770-830, 500-720) is unlit.
  - The flashlight is a straight-edged wedge that passes through cars and HUD space (`raid_night.png`, `crit/20_suburb_dusk.png`).
  - The dark HUD chips (task, NIGHT) merge with the night ground.
- **CHANGE:**
  - Centre the glow on the lantern glass, add an emissive lantern sprite state at night, and add a soft warm pool on the ground below.
  - Soften the beam edges (a cosine falloff over the outer 15% of the angle) and add a short darker core near the hero.
  - At night, raise the HUD chip opacity to about 85% and add a 1-px light rim.

### 15. Labels and corpses sorted under world sprites
- **WHAT:**
  - `car_search.png` (870-1010, 460-520): the "SEARCHING" text and bar are drawn under the hero's head ("SEA[head]HING", crop `c_search.png`).
  - `boss_down.png` (1090-1250, 430-560): the boss corpse lies on the yellow house's roof ridge, because it is sorted behind the house but sticks out above the roof (crop `c_bossdown.png`).
  - `pt_thr/L2_school_07_end.jpg` (380-460, 40-60): "BACKPACK FULL" is drawn under the HUD clock.
- **CHANGE:**
  - Draw progress labels and floating texts in an overlay pass above all world sprites, and keep them off the HUD rows (clamp to y > 200 view px).
  - On boss death, push the corpse to the nearest free ground cell in front of buildings, or play the death fall toward the camera.

---

## 3. Polish checklist (critics.md §0)

| # | Item | Result | Evidence |
|---|---|---|---|
| 1 | One rendering family | **PASS** | All sprites, buildings and the county map share the same cel-painted ink style. Code-drawn shapes are covered under 3 and 11. |
| 2 | One texel density | **PASS (minor)** | Props, characters and vehicles match. Ground coins and loot icons read slightly large (`pt_thr/L1_supermarket_07_boss` loot). |
| 3 | One outline weight and light direction | **FAIL** | Code-drawn projectiles, telegraph rings and lanes, white range rings and explosion chips have no ink outline (fix 11). |
| 4 | HUD like a shipped game | **FAIL** | Wrong task (1), sub-11-px labels (8), the THROW collision (9), and mixed backings: CLEARED and the coin counter float as outlined text while the clock and night label sit on chips. The NEW TASK banner overlaps the task widget and the DAY chip (`hud_worst.png` 560-1360, 150-265). |
| 5 | Effect starts at its emitter | **PARTIAL FAIL** | The lamp glow is offset above the lantern (14). The flashlight starts at the hero (pass). The explosion is centred at the impact (pass). |
| 6 | Characters articulate | **N/A from stills** | Poses look planted. Leave this to the motion critic. |
| 7 | Grounding and sorting | **FAIL** | Hero on van roofs (6), corpse on a roof and SEARCHING under the hero (15), the dog standing inside a picket fence (`crit/18_suburb_throw_boom.png` 1080-1220, 440-520), and the farm "RULE" text under props (farm). |
| 8 | No generator artifacts | **FAIL** | Magenta key holes (3), lime slab halos (5) and lot tile seams (4). |
| 9 | No placeholder tells | **FAIL** | The Equipment menu (10), grey lock discs (12), blank billboards, sandwich board and flag, and the farm big map (farm). |
| 10 | States read at a glance | **PARTIAL** | Weapon condition bars have tiny unlabeled icons next to SWAP. Locked locations show only a grey disc. Container break and search states read well. |
| 11 | No primitive-shape effects | **FAIL** | Flat telegraphs and projectiles (11), the thin white aim and range rings (`crit/17_suburb_throw.png` 820-1300, 150-560; `cont_break.png` 600-1240, 240-920), and the flat white ellipse in the explosion. Loot and acid glows are flat radial blobs (`pt_thr/L1_supermarket_07_boss` 120-330, 60-200; `zombie_types.png` around (1540,230)). |

---

## 4. Minor issues

- **Dirt paths meeting the road** end as straight-sided rectangles with a frayed cap pasted onto the asphalt (`raid_suburb.png` 980-1100, 610-660, crop `c_sub_road.png`). Use a curb break or driveway sprite where a path meets the road.
- **Blank white faces** on billboards, the sandwich board and the school flag (`raid_supermarket` 800-1060, 70-280; `land_school` flag; `raid_gas` bottom-right). Add faded ads or text in the world style.
- **Explosion** (`crit/17_suburb_throw.png` 1000-1250, 260-420): an orange haze plus a flat white ellipse plus square black chips. It needs a bright shaped core flash (2-3 frames), a smoke puff that rises and darkens, and shaped debris sprites.
- **Container break debris** is flat brown rectangles (`cont_break.png` around (1350-1500, 860-960)).
- **Loot glows** are oversized (about 3x the item) and green-tinted, so it is unclear what is glowing (`pt_thr/L1_supermarket_07_boss`). Shrink them to about 1.3x and use a warm white.
- **Tree canopies** near the top edge fade out even when the hero is far below them (`pt_thr/L1_industrial_05_death` 120-450, 0-250).
- **Death moment:** there is only the floating line "YOU GOT BITTEN. AGAIN." while the HUD stays fully live (`pt_thr/L1_industrial_05_death`, `L1_park_03_death`). Add a short desaturate and vignette and fade the HUD before the respawn.
- **Menus:** the world and HUD show through the dim. "RULE #1" floats inside the Hero, Equipment and Tasks menus, and the clock shows under the EQUIPMENT title. Raise the dim to about 85% or blur, and hide the HUD under modals.
- **Hero menu:** the HEADSHOT description ends about 4 px from the stat bar (`crit/05_menu_hero.png` around (860,520)). The descriptions need their own line or a narrower bar.
- **Briefing:** the weapon condition bars have no weapon names, and the "YOU CARRY" column is half empty when there are no warnings.
- **Coin counter:** "×999999" (`hud_worst.png` 1590-1810, 280-320) fits, but it crowds the minimap frame and overlaps world sprites with no backing.
- **Gas canopy occlusion fade** leaves a faint pink ghost rectangle of the roof edge (`land_gas.png` 640-1240, 600-760). Acceptable, but a dither fade would look cleaner.

---

## 5. Farm-only issues (colleague's area, lower priority)

- **"RULE #1 / #2" ground text** is drawn under the props: pumpkins cover "RULE #1" (`crit/04_farm_cleared.png` 1220-1530, 680-705; `crit/11_menu_build.png`). Draw the rules as a screen overlay, or sort them above the props.
- **Farm big map and minimap** are a flat green rectangle with brown blocks and coloured dots (`crit/09_menu_bigmap.png`). This looks like a placeholder next to the raids' baked picture. Bake the farm the same way as the raids (`minimap_bake.mjs`).
- **Big-map title** "THE FARM" sits on top of the ghosted "CLEARED 29/39" HUD text (`crit/09_menu_bigmap.png` 400-520, 10-35).
- **NEW TASK banner** fades over the task widget and DAY chip at the start (`start.png`, `hud_worst.png`). Give it its own row below the clock.
- **No death screen captured:** after the death in the phone session, the frames named `21_…`–`26_…` show the farm on Day 1 at LV1 with the HUD live. Check that the death and respawn flow has a visible card.
