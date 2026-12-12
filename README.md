# RHYTHM & RAGE: R&B LEGENDS

**The Stage Is Now a Battleground.**

A browser-based 3D (2.5D) fighting game prototype. Original fictional fighters, a deterministic 60 Hz fighting engine, a music-driven Rhythm Meter, and procedural soundtrack and sound effects.

> Private development prototype. Everything visible in the game is original or permissively licensed; see `docs/ASSET_LICENSES.md`.

## Quick start

Requirements: Node.js 20+ and a desktop browser with WebGPU or WebGL 2 (current Chrome, Edge or Firefox).

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type-check and build the production bundle into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run test` | Unit tests (Vitest): combat engine, AI, persistence, clip selection, Final Note, remapping |
| `npm run test:e2e` | Browser tests (Playwright). First run `npx playwright install chromium` |

## How to play

Title screen: press any key or button. **Shift + Enter** on the title skips straight into a CPU match (fast start for testing).

| Action | Keyboard (P1) | Keyboard (P2) | PlayStation | Xbox |
|---|---|---|---|---|
| Move / jump / crouch | W A S D | Arrow keys | D-pad / Left stick | D-pad / Left stick |
| Light punch | J | Numpad 4 | Square | X |
| Heavy punch | K | Numpad 5 | Triangle | Y |
| Light kick | L | Numpad 1 | Cross | A |
| Heavy kick | I | Numpad 2 | Circle | B |
| Block (hold) | Space | Numpad 0 | R2 | RT |
| Throw | U | Numpad 6 | L1 | LB |
| Special modifier | O | Numpad 3 | R1 | RB |
| Super / Rage | P | Numpad + | L2 + R2 (or L2) | LT + RT (or LT) |
| Pause | Esc | Esc | Options | Menu |

- **Block** high/mid by holding Block; hold **Down + Block** for lows. Overheads (Forward + HP, and all air attacks) must be blocked standing.
- **Perfect Block**: press Block just before the hit (no chip damage, extra meter).
- **Throw** beats blocking. Press Throw right as you're grabbed to **tech**.
- **Dash**: double-tap forward or back.
- **Specials**: Special + Punch, Special + Kick. Normals can cancel into specials on hit or block.
- **Super**: costs 2 Rhythm Meter levels (GROOVE).
- **Rhythm Meter** (FLOW, GROOVE, PLATINUM, RAGE) fills from hits, blocks and Perfect Blocks; hits that land **on the beat** (purple pulse under the timer) earn 50% more.
- **Rage Mode**: at 30% health or less with 1 meter level, press **Block + Super** (once per round): damage up 15%, more meter.
- **THE FINAL NOTE**: after the K.O. that wins the match, a gold prompt appears for about two seconds. Press **Super** to perform your fighter's finishing cinematic (any button skips it). It never changes the result.
- **Remapping**: Settings > Controls. Click a binding and press the new key or controller button; a key already in use swaps places. Bindings are saved; Reset to Defaults restores them.
- Training: **F1** hitboxes, **F2** cycles the dummy (stand, crouch, block, low block, jump, CPU), **Backspace** resets positions.

## Architecture

```
src/
  combat/       Pure TypeScript fighting simulation (no React/Babylon/DOM). Fixed 60 Hz, deterministic.
  data/         Fighter stats, frame data and moves; arena registry. Balance lives here.
  ai/           CPU opponent: reacts to a delayed view of the opponent, never reads inputs.
  input/        Keyboard + Gamepad API -> input bits. Bindings are data.
  engine/       Fixed-step loop and the GameApp controller that wires everything together.
  game-modes/   MatchSession (sim + loop + controllers), training dummy.
  render/       Babylon.js scene: interpolated rendering of the sim, debug hitboxes, Final Note director.
  characters/   Fighter views: realistic skinned GLB models (default) or the stylised procedural fallback, behind one interface.
  animations/   Clip selection from sim state (sampled from frame counters, so it stays in sync with the sim) and the fallback pose library.
  arenas/       The Underground, The Recording Studio (procedural).
  camera/       Side-view fight camera with cinematic moments.
  effects/      Particles, projectiles, procedural textures.
  audio/        Web Audio: procedural SFX, adaptive music, announcer.
  ui/           React menus, HUD, overlays.
  settings/     Persisted settings (localStorage).
  progression/  Local stats and Platinum Points; export/import.
```

The simulation owns every gameplay decision: hitboxes/hurtboxes/pushboxes, startup/active/recovery frames, hitstun/blockstun/hitstop, combo scaling, hitstun decay, juggle limits, counter hits, chip, guard break, throws and techs, input buffering, cancels, meter, rage, rounds, timer, KOs. Rendering only reads it and interpolates between frames, so the game runs the same at 60, 144 or 240 Hz.

The renderer prefers **WebGPU** and falls back to **WebGL 2** automatically (Settings > Graphics shows which one is active).

## Characters

The two fighters are original characters built by `tools/character-builder` from CC0 sources (the MakeHuman body, eyes and rig; the Mesh2Motion animation library). The builder writes the GLB files in `public/assets/`; the game loads them at runtime. See `docs/CHARACTER_PIPELINE.md` for how to rebuild them and how a licensed, approved model can drop in later.

```bash
bash tools/character-builder/fetch-sources.sh   # sparse-clones the CC0 sources at pinned commits (~150 MB, not committed)
node tools/character-builder/build.mjs          # writes public/assets/characters/*.glb, animations and src/data/characterModels.generated.json
```

## Personal pack (local play only)

You can re-skin the roster for your own private play with 2D art: unzip a pack so you have `personal-pack/manifest.json` next to `package.json`, then run `npm run dev` and open http://localhost:5173. Each entry appears on character select with its own name, portrait and pose art, and plays exactly like the existing fighter it names as `base` (same 3D model and moves).

- `personal-pack/` is git-ignored and served only by the local dev/preview server. It is never bundled into `dist/` or deployed.
- Manifest format: `{ "entries": [{ "id": "nova", "name": "Nova", "base": "empress", "portrait": "nova/portrait.jpg", "art": ["nova/pose1.jpg"] }] }` (paths are inside the pack folder; jpg/png/webp).
- Only use art you have the right to use; do not share builds or screenshots that contain other people's likenesses without permission.

## Deployment (Vercel or any static host)

`npm run build` produces a static `dist/` folder with relative asset paths. `vercel.json` is included: import the repository in Vercel, or run `npx vercel` and accept the detected settings. No environment variables, servers, databases or paid APIs are required.

An unlisted URL is not access control. For private testing use Vercel's Deployment Protection (password or Vercel Authentication) or a host with real access control.

Environment flags (`.env.example`):
- `VITE_ENABLE_DEV_TOOLS=true` exposes the debug handle `window.__rr` in a production build. It is always on in `npm run dev` and off in production builds by default.

## Troubleshooting

- **Black screen / "Graphics could not start"**: enable hardware acceleration in browser settings; update GPU drivers; try Chrome or Edge.
- **Low FPS**: Settings > Graphics > Low, or lower Render scale. Turn on Show FPS to check.
- **No sound**: browsers block audio until the first key press or click; press a key on the title screen.
- **Controller not detected**: press any button on it (browsers hide controllers until then). Check Settings > Controller Test.
- **Keys dropping with two players on one keyboard**: many keyboards can't register more than 3-4 keys at once (ghosting). Use a controller for one player.

## Status and limitations

See `docs/ROADMAP.md` and `docs/ASSET_REQUIREMENTS.md`. In short: two original fighters with realistic models built from CC0 parts (a step up from the prototype, still short of a hand-sculpted AAA character); two arenas; Arcade, Story, Online, Create a Fighter, The Vault and Leaderboards are labelled Coming Soon. Hardware controller testing has not been done (no physical controller in the build environment).

## Git LFS

`.gitattributes` routes GLB/GLTF/FBX/KTX2/audio/PSD files through Git LFS, **except** the runtime GLBs under `public/assets/`, which are plain git blobs so static hosts serve the real files. Run `git lfs install` before adding other binary assets.
