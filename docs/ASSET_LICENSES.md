# Asset Licensing Registry

Every asset in the playable build is listed here. Update this file **before** adding any external asset.

## Third-party code (npm dependencies shipped in the build)

| Asset | Creator | Source | License | Commercial use | Attribution | Modification | Purchase | Restrictions |
|---|---|---|---|---|---|---|---|---|
| Babylon.js (`@babylonjs/core` 9.39.0) | Babylon.js team / Microsoft | https://github.com/BabylonJS/Babylon.js | Apache-2.0 | Yes | Keep license notice | Yes | Free | None beyond Apache-2.0 |
| React / React DOM 19.2.0 | Meta | https://github.com/facebook/react | MIT | Yes | Keep license notice | Yes | Free | None |

Dev-only tools (not shipped): Vite (MIT), TypeScript (Apache-2.0), Vitest (MIT), Playwright (Apache-2.0), @vitejs/plugin-react (MIT).

## Art, audio and characters

| Asset | Creator | Source | License | Notes |
|---|---|---|---|---|
| The Phantom 3D model (procedural rig) | Project (generated in code, `src/characters/rig.ts`) | Original | Owned by project | Placeholder quality; to be replaced by a production GLB |
| The Empress 3D model (procedural rig) | Project (generated in code) | Original | Owned by project | Placeholder quality; to be replaced by a production GLB |
| Fighter animations (pose library) | Project (`src/animations/poses.ts`) | Original | Owned by project | Procedural keyframes; production mocap/keyframe GLB animations planned |
| The Underground arena | Project (`src/arenas/underground.ts`) | Original | Owned by project | Procedural geometry and textures |
| Character portraits (SVG) | Project (`src/ui/Portrait.tsx`) | Original | Owned by project | Stylised placeholders |
| RHYTHM & RAGE logo (SVG) | Project (`src/ui/Logo.tsx`) | Original | Owned by project | Uses system fonts (Impact / Arial Black) for rendering only; no font files are bundled |
| Soundtrack | Project (`src/audio/audioEngine.ts`) | Original, synthesised live | Owned by project | Original chord progression and drum programming; no samples |
| Sound effects | Project (synthesised live) | Original | Owned by project | No recorded samples |
| Announcer voice | User's operating-system speech voice via the Web Speech API | Browser/OS | Provided by the user's OS | Optional, off-switch in Settings. Not bundled, not cloned from anyone. Replace with a licensed voice actor before release |

**External binary assets currently in the repository: none.**

## Talent licensing

The game build contains **only original fictional fighters**. No real person's name, likeness, voice or music is in the code, data or assets.
The registry of proposed licensed performers (name/likeness/voice/music rights and approval status) is kept **outside this repository**, because this repository is public. No licensed performer may be added to the build without documented authorization recorded in that private registry.
