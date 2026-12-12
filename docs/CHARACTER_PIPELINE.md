# Character pipeline

How the fighters are built, how they reach the game, and how a different model (for example a licensed, approved one) drops in later.

## Rights rule (read first)

- The playable build contains **only original fictional fighters**.
- Do not model, sculpt, fit, texture or animate any character to resemble a real person (face, body, hairstyle, signature clothing, tattoos, voice or trademark moves) unless **documented written authorization** for that person's name, likeness and voice exists and is recorded in the private talent registry (kept outside this public repository).
- Do not use photos, scans, video, voice recordings or motion capture of a real person without the same authorization, and do not train or run likeness or voice-cloning tools on them.
- Every external source must be CC0 or otherwise licensed for commercial use and modification, and recorded in `docs/ASSET_LICENSES.md` **before** it is added.

## What is built today

`tools/character-builder/` turns CC0 source data into runtime assets:

| Step | File | What it does |
|---|---|---|
| Fetch | `fetch-sources.sh` | Sparse-clones MPFB2, MakeHuman and Mesh2Motion at pinned commits into `.cache/` (git-ignored). |
| Define | `characters.mjs` | Each fighter: body shape (MakeHuman macro and face targets), skin tone, hair style, outfit layers, accessories; and the clip list for the animation library. |
| Build | `build.mjs` | Shapes the body, fits eyes and lashes, builds outfit shells, shoes and hair, paints skin and hair textures, skins everything to the game-engine rig, bakes the shared T-pose, writes GLBs, and retargets the Mesh2Motion clips into one animation library. |

Outputs (committed, plain git blobs, not LFS):

- `public/assets/characters/<id>.glb`: skinned mesh, one primitive per material (`skin`, `hair`, `eyes`, `lashes`, and outfit materials such as `jacket`, `coat`, `shoes`).
- `public/assets/animations/fighter-anims.glb`: 43 clips shared by every fighter.
- `src/data/characterModels.generated.json`: heights, hip heights, clip durations, loop flags and contact times.

Rebuild:

```bash
bash tools/character-builder/fetch-sources.sh
node tools/character-builder/build.mjs            # all fighters + animation library
node tools/character-builder/build.mjs --only=phantom
```

## Runtime

- `src/characters/modelRegistry.ts` maps a fighter's `model` id to its GLB, costume material slots and clip choices.
- `src/characters/skinnedCharacter.ts` loads the model and the shared library, retargets tracks by bone name, scales pelvis motion by hip height, applies PBR materials and costume colours, and cross-fades clips.
- `src/animations/clipSelect.ts` picks the clip and time from the **simulation state** (state, frame counters, move). Attack clips are time-warped so the clip's contact frame lands on the move's first active frame. The renderer never changes gameplay.
- If a model fails to load, or "Realistic fighter models" is off, the stylised procedural fallback (`src/characters/proceduralCharacter.ts`) is used.

## Skeleton contract: `rr-humanoid-v1`

A model drops in without code changes when it:

1. Is a skinned glTF 2.0 / GLB file, in metres, Y-up, facing +Z, in a **T-pose** matching the shared rest orientation.
2. Uses Unreal-style bone names: `root`, `pelvis`, `spine_01..03`, `neck_01`, `head`, `clavicle_l/r`, `upperarm_l/r`, `lowerarm_l/r`, `hand_l/r`, finger bones (`thumb_01_l` ...), `thigh_l/r`, `calf_l/r`, `foot_l/r`, `ball_l/r`. A model with other names supplies `boneMap` (model bone name → library bone name) in its registry entry.
3. Splits materials by purpose and names them so costumes can recolour them (`skin`, `hair`, plus outfit names listed in `materialSlots`).
4. Has `extras.rhythmRage = { height, hipHeight, skeleton: "rr-humanoid-v1" }` on the scene, or the same numbers in its registry entry.
5. Keeps to the performance budget: about 30k triangles (the current fighters are ~30.5k), textures at most 2048², one skinned mesh, at most 4 weights per vertex.

To add one:

1. Record the asset's source and licence in `docs/ASSET_LICENSES.md` (and, for a real performer, confirm the private registry shows signed authorization for name, likeness and voice).
2. Put the GLB in `public/assets/characters/`.
3. Add a `MODEL_REGISTRY` entry with `url`, `height`, `hipHeight`, `materialSlots`, `clipConfig` and `source`.
4. Point the fighter definition's `model` at that id. Hitboxes and frame data stay in `src/data/fighters/` and are unaffected by the model.
5. Run `npm test` and `npm run test:e2e`, and check the fighter in the character select preview and in a match.

## Known limits of the current models

- Hair is a sculpted shell with a coil texture, not strand or card hair.
- Outfits are offset shells of the body; there is no cloth simulation or modelled wrinkles.
- No facial blend shapes yet, so faces do not change expression.
- Some fighting moves reuse general-purpose CC0 clips (for example a spin kick standing in for a super), so a fighting-game motion set is the biggest remaining realism gain.
