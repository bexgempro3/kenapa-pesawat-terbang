# Aero-Atelier: Paper & Brass Wind-Tunnel Diorama — Style Bible

> A handcrafted mid-century aeronautical museum diorama rendered in tactile 2.5D layered depth, where thick die-cut cotton cardstock clouds, laminated balsa ribs, riveted matte aluminum reliefs, and satin machined brass instruments occupy distinct physical Z-planes lit by warm studio daylight.
> References (visual grammar only): mid-century Swiss technical aviation charts, Japanese layered papercraft shadow-boxes, studio tabletop architectural models, and Wes Anderson miniature lighting grammar.

## 1. Essence, and what it is not
- **Core Premise:** Complex physical forces become immediately tangible when rendered as precision paper-wood-and-brass laboratory miniatures layered across real depth planes with crisp cast shadows and clean Swiss drafting callouts.
- **One-Glance Traits:**
  1. Distinct physical Z-depth planes (`0.08m` to `1.8m` separation) with real die-cut cardstock edge thickness (`0.04–0.07m`) casting soft directional shadows onto deeper layers.
  2. Tactile daylight studio palette: sunlit cirrus slate-blue backdrop, warm 350gsm cotton-rag paper, brushed matte aluminum with micro-rivets, laminated birch wood internals, vermilion aviation markings, and satin brass hardware.
  3. Shallow-extruded 2.5D sculpted hero reliefs (curved Bezier profiles, beveled chamfers, articulated brass pins and hinges) viewed from controlled telephoto/mild-perspective angles (`FOV 26°–34°`).
  4. Color-coded physical airflow ribbons & world-pinned Swiss hairline drafting vectors (cerulean teal for fast low-pressure flow, vermilion for dense high-pressure / downwash thrust).
- **What it is NOT:**
  - NOT a dark neon-glow tech demo or black-void hologram UI.
  - NOT flat 2D vector clipart lacking physical thickness, light falloff, or cast shadows.
  - NOT photorealistic CGI flight-simulator terrain with noisy procedural oceans or generic glossy plastic boxes.
  - NOT a slide-deck explainer covered in rounded SaaS cards, drop-shadow badges, or emoji icons.

## 2. Materials & rendering
- **Medium & Render Pipeline:** Three.js WebGL2 HDR MSAA `WebGLRenderTarget` (`HalfFloatType`, `samples: 4`) into `EffectComposer` (`RenderPass` -> `GTAOPass` for crisp layer-crease contact AO -> `OutputPass` with `ACESFilmicToneMapping` + `SRGBColorSpace`), layered beneath a pixel-matched transparent Canvas 2D overlay (`720x1280`) for hairline technical vectors, protractor ticks, and editorial subtitles.
- **Scale & Form Construction:** Metric miniature diorama scale (`1 unit = 1m`, hero assembly spans `~3.2–4.2m` wide inside a `9:16` vertical theatrical proscenium). All cardstock silhouettes and airfoil/fuselage profiles are built from smooth Bezier curves (`THREE.Shape` -> beveled `ExtrudeGeometry`), turned brass dials via `LatheGeometry`, and curved airflow conduits via `TubeGeometry` / instanced segmented ribbons. Zero un-beveled primitive box/cylinder kitbashing.
- **Surface Finish & Textures:** Pre-baked 512–1024px offscreen `<canvas>` PBR maps (`map` + `roughnessMap` + `bumpMap`):
  - *350gsm Cotton Cardstock:* subtle multi-frequency paper pulp grain, matte `roughness: 0.88–0.96`, micro-bump `0.006`.
  - *Riveted Matte Aluminum:* soft brushed horizontal grain, subtle panel seam grooves, tiny recessed rivet rows, `metalness: 0.35`, `roughness: 0.42–0.56`.
  - *Laminated Balsa / Birch Wood:* warm blonde wood grain rings for cutaway ribs, `roughness: 0.68–0.78`.
  - *Satin Machined Brass:* subtle concentric/brushed lathe sheen for hinges, wind-tunnel louvers, and manometer rings, `metalness: 0.82`, `roughness: 0.28–0.36`.
- **Lighting & Shadows:** Custom procedural daylight studio PMREM IBL dome (pale sky zenith `#E8F0F6`, warm parchment horizon `#F5EDE2`, soft bounce floor `#C9C0B5` + two studio softbox panels) paired with 1 primary warm-daylight `DirectionalLight` (`#FFF6E8`, intensity `2.1`, top-front-left `[-5, 9, 10]`, `2048x2048` `PCFSoftShadowMap`, tight frustum, `bias: -0.0004`, `normalBias: 0.02`) and 1 cool sky rim/fill light (`#B7D4EC`, intensity `0.65`, no shadow) to carve crisp layer separation without muddy darks.
- **Effects in This Medium:** Airflow is rendered as sleek thin laminated paper/silk ribbon strips flowing along mathematically computed streamlines; speed is shown through ribbon spacing, length, and color shift; wake turbulence and wingtip vortices manifest as coiled paper-streamer spirals; exhaust heat reads as warm translucent amber-cream ribbon trails rather than noisy smoke sprites.

## 3. Colour logic
- **Color Relationships:** Background sky paper and layered clouds stay quiet, desaturated, and luminous (`70%+` frame coverage) so the warm aluminum-and-vermilion aircraft and color-coded airflow ribbons command immediate figure-ground contrast. Dark shadows anchor in deep Prussian slate (`#1D2C3A`), never pure `#000000`. Cerulean (`#2A7B9B`) is reserved strictly for fast low-pressure airflow/lift indicators; vermilion (`#C84B31` / `#D45532`) marks aircraft heritage accents, high-pressure zones, and thrust/downwash vectors; brass (`#B8924A`) marks mechanical pivots, gauges, and framing louvers.
- **Palette:**

| Role | Hex | Usage & Coverage |
| :--- | :--- | :--- |
| Primary Background / Sky | `#DCE6EE` -> `#F2EAE0` | Layered sunlit cirrus sky paper warming toward lower horizon (~55% frame) |
| Shadow / Dark Anchor | `#1D2C3A` | Wind-tunnel chamber backing, deep slate ink typography, instrument dials (~10% frame) |
| Midtone / Structure | `#F4EFE6` / `#C7D3DC` | Die-cut 350gsm cloud flats, runway paper strips, warm studio stage (~20% frame) |
| Hero Subject | `#E6DFD3` / `#D8C39E` | Riveted matte aluminum skin & laminated birch internal ribs (~10% frame) |
| Focal Accent / Light | `#C84B31` / `#2A7B9B` / `#B8924A` | Vermilion high-pressure & tail accents, Cerulean low-pressure lift ribbons, Satin brass hardware (~5% frame) |
| Typography / Caption | `#182532` / `#FAF6EE` | Deep slate ink on daylight sky; warm cotton cream with subtle slate soft-halo on darker chamber shots |

## 4. Type & subtitles
- **Self-Hosted Fonts:** `Plus Jakarta Sans` (variable bold/medium) for editorial headings & subtitles, paired with `IBM Plex Mono` (Medium/SemiBold) for scientific telemetry, angle-of-attack degrees, and vector labels (`assets/fonts/`).
- **Medium-Native Treatment:** Unboxed Swiss technical drafting aesthetic. Opening title integrates directly onto the upper sky cardstock plane with thin horizontal calibration rules (`1px` brass/slate hairlines) and disappears gracefully via upward parallax reveal. World-pinned vector labels (`LIFT`, `WEIGHT`, `THRUST`, `DRAG`, `α = 8°`) attach via crisp leader lines with solid `3px` brass anchor dots. Vertical 9:16 subtitles sit cleanly centered at `y = 79%` (max 34 chars/line, `28px` Plus Jakarta Sans SemiBold, high contrast with a soft feather edge—never boxed UI pills).

## 5. Motion quality
- **Cadence & Weight:** Smooth 24fps physical inertia with critically damped spring settles (`overshoot <= 4%`) for mechanical brass dials, flaps, and cutaway panels; resting diorama structures remain firmly planted while moving air ribbons glide continuously at velocity-modulated speeds.
- **Contrast Between Layers:** Fast fluid airflow ribbons and spinning turbofan blades contrast sharply against deliberate, weighted mechanical actuations (flaps lowering, cutaway aluminum skin sliding forward on brass pins, aircraft pitch rotation) and slow, stately multiplane cloud drift.

## 6. Camera grammar
- **Lenses & Framing:** Vertical `720x1280` (`9:16`) telephoto diorama framing (`FOV 28°–34°`, `near: 0.1`, `far: 60`) stacking vertical physics concepts cleanly across the tall frame (sky/low-pressure top third, hero wing/aircraft middle band, downwash/runway/high-pressure lower third, subtitles in safe lower margin `y = 79%`).
- **Movement Vocabulary:** Motivated 2.5D moves only—lateral parallax tracking glides, deliberate push-in to cutaway macro, slight diorama perspective tilt (`±10°–15°`) to prove physical Z-depth, vertical crane climb following liftoff, and locked tripod compositions when technical vectors & gauges need effortless reading. Never continuous aimless orbiting.

## 7. Sound palette
- **Foley & Material Texture:** Tactile laboratory + real aviation hybrid—CC0 jet turbine spool, steady wind-tunnel airflow, crisp cardstock layer slides, and precision Python DSP physical-modeling brass clicks (`modal()`), aerodynamic ribbon sweeps (`swept_bp()`), and weighted liftoff sub-bass (`sweep()`).
- **Space, Voice & Silence:** Intimate wooden-atelier studio reverb (`room(size=0.35, mix=0.18, damp=0.58)`) for mechanical/paper foley opening into wider airy space on open-sky shots; calm, authoritative documentary narration (`Charon`); one deliberate `0.6s` ambient pull-back right before the aircraft lifts off the runway.

## 8. Native moves
- **Diorama Layer-Peel Cutaway:** Exterior riveted aluminum panel glides forward along physical brass alignment pins and dissolves cleanly, exposing laminated birch ribs and internal spars beneath.
- **Brass Wind-Tunnel Louver Wipe:** Vertical machined brass & matte cardstock calibration slats sweep across the foreground Z-plane to transition organically between outdoor runway diorama and indoor wind-tunnel test chamber.
- **Multiplane Parallax Dive:** Camera trucks/cranes across 5–6 separated cardstock cloud and runway Z-planes so foreground layers sweep past while distant planes shift subtly, emphasizing physical depth and shadow motion.
- **World-Pinned Vector Etching:** Force arrows, angle-of-attack protractors, and pressure deltas project live from 3D wing anchors onto the 2D drafting overlay as brass-and-ink technical schematics that rotate and scale seamlessly with the model.

## 9. Pitfalls of this medium
- **Flat-2D Illusion Collapse** -> Enforce explicit Z-plane separation (`>= 0.15m` between major diorama sheets), bevel thickness (`>= 0.04m`), directional key-light shadows across layers, and `8°–14°` camera angle offsets so layer depth is unmistakable.
- **Coplanar Z-Fighting on Cutaway & Decals** -> Offset layered skin, stripes, and runway markings by `>= 0.008m` in local Z/Y and enable `polygonOffset` where decals meet surfaces.
- **Vertical 9:16 Horizontal Clipping** -> Size hero aircraft/airfoil span to `<= 82%` of the horizontal viewport width at closest framing; audit every shot's left/right margin on `720x1280` QA sheets.
- **Subtitle Collision with Action** -> Keep hero subjects and primary downwash arrows above `y = 73%` of the frame height so `y = 79%` subtitles remain 100% legible and unobstructed.
- **Scientifically Wrong Airflow (Equal Transit Myth)** -> Compute upper-surface streamlines strictly faster (`1.38x–1.55x` velocity) so upper particles overtake lower particles well ahead of the trailing edge, and visibly deflect the exiting wake downward (`downwash`) proportional to Angle of Attack.
- **Per-Frame GC/Allocation Jitter or SwiftShader Slowdowns** -> Pre-allocate all geometries, textures, instanced streamline transforms, and scratch `THREE.Vector3`s at init; keep active draw calls `< 70`.
