# Asset Requirements (what must be upgraded)

The prototype is fully playable with procedural, original placeholder assets. To reach the visual bar in the brief, these production assets are needed. All must be original or licensed for commercial use, and logged in `ASSET_LICENSES.md`.

## Characters (per fighter)
- Rigged, skinned GLB (humanoid skeleton, ~30-60k triangles for hero LOD, plus a lower LOD).
- Distinct face with blendshapes for expressions (optional for v1).
- 2+ costume variants (material swaps or mesh variants).
- Textures: PBR (base color, normal, ORM), 2K, KTX2/Basis compressed.
- Animation set (GLB, same skeleton): stance/idle, walk F/B, dash F/B, jump (start/air/land), crouch, LP/HP/LK/HK (standing, crouching, air), overhead, throw + thrown, 2 specials, super, hit reactions (high/low/air), block (high/low), knockdown, get-up, victory, defeat, intro.
- Animation timing must match the frame data in `src/data/fighters/*.ts` (or the frame data is tuned to the animation). The simulation, not the animation, decides hits.

Integration point: implement a GLB-backed class with the same surface as `FighterRig` (`root`, `meshes`, `setPose`/clip playback, `dispose`) and map clip names to the animation ids in `src/animations/poses.ts`.

Possible sources: commissioned 3D artist (recommended for original characters); CC0 bases (e.g. Quaternius) for interim upgrades. Mixamo content has license restrictions and should not be used without legal review.

## Arenas
- The Underground and The Recording Studio as optimised GLB scenes with baked lighting, emissive neon textures, and an animated crowd (vertex-animated or instanced rig).

## Audio
- Licensed or commissioned original soundtrack stems (for adaptive layering: base, combat, intense, rage, victory).
- Recorded SFX pack (impacts, whooshes, blocks, footsteps, crowd).
- Original announcer voice actor recording all lines (Welcome to Rhythm & Battle, Round One, Fight!, Perfect Block!, Platinum Combo!, Rage Activated!, Final Note!, Knockout!, Winner!, The Crown Is Yours!).

## UI
- Final portraits and full-body renders for each fighter (can be rendered from the GLB models).
- Licensed display typeface (web font license) for the logo/menus.
