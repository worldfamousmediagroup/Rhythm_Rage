# Final Judgments (finishing moves)

## How it works
- After the K.O. that decides the match, the announcer calls **DELIVER FINAL JUDGMENT!** and the winner gets a window to enter their command. The window is 10 seconds by default and can be set to 5, 10, 15 or 20 seconds in Settings.
- The match result is already decided: the simulation holds still during the prompt and the cinematic, and nothing in either one changes the score.
- Commands are character-specific. → means toward the opponent. Settings → *Simplified finisher commands* turns this into a single **Super** press, or **↓ Super** for a Stage Finale.
- The window counts real seconds, so it is the same length on slow devices.
- Block declines Final Judgment. Any button skips the cinematic.
- A CPU winner decides on its own.

## Code
| Part | File |
| --- | --- |
| Script types (timeline tracks: actors, camera, light, props, fx, slow motion, lines) | `src/finishers/types.ts` |
| Command matcher, input history | `src/finishers/commands.ts` |
| Shared shots, colours, impact helper, default loser/outro tracks | `src/finishers/kit.ts` |
| The 25 roster primaries + planned Encore / Ultimate slots | `src/finishers/catalog.ts` |
| Stage Finales (built + planned) | `src/finishers/stage.ts` |
| Lookup, developer overrides | `src/finishers/index.ts` |
| Renderer: plays a script (camera, lights, props, particles, slow motion) | `src/render/finalNoteDirector.ts` |
| Procedural props (eclipse, sun, throne, web, lasso, …) | `src/render/finisherProps.ts` |
| Offer / timer / practice loop | `src/game-modes/matchSession.ts` |
| Prompt, subtitles, banner | `src/ui/screens/Hud.tsx` |
| Collection, Practice, Developer tabs | `src/ui/screens/FinishersScreen.tsx` |

Private legendary fighters keep their scripts in the git-ignored `src/private/finishers/`.

## Status
- **Built:** one primary Final Judgment for each of the 24 roster fighters and The Executive, plus the private legends. There is one Stage Finale, *Studio Feedback*, on The Recording Studio. Practice mode, the collection with completion %, and developer controls are done. The developer controls are owner builds only.
- **Planned, shown as locked:** Encore and Ultimate Final Judgments for every fighter. Arcade wins are counted per fighter (Encore progress); tournament mode does not exist yet.
- **Planned:** Stage Finales for the painted arenas. They need 3D set pieces; the painted backdrops are flat images. See `PLANNED_STAGE_FINALES` in `stage.ts` for each one's requirements.
- **Planned:** Duet finishers, which need tag-team gameplay.

## Assets still needed for full-quality cinematics
- Unique motion-captured or keyframed animations, such as a hat throw and catch, arms crossed, hair moves and throne sits. The scripts now use the shared fight clips plus procedural props.
- Recorded voice lines. Lines appear as subtitles, and the announcer uses the browser's speech voice when it is enabled.
- Music stings. The finisher sting is synthesised.
- 3D arena set pieces for the Stage Finales.
