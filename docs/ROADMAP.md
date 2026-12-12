# Roadmap

## Status (milestone 1, Phases 1-2)
Done: project foundation, 60 Hz deterministic sim, rendering, input (keyboard + gamepad), main menu, character select, The Underground arena, two original fighters (The Phantom, The Empress), movement, attacks, blocking (high/low), throws + techs, specials, supers, Rhythm Meter + on-beat bonus, Rage Mode, hit detection, health, rounds, timer, KO/timeout/draw/double KO, CPU opponent (5 levels), pause, rematch, training mode, local versus, settings, local progression.

## Milestone 2 (done)
1. Realistic original fighters: skinned GLB models built from CC0 MakeHuman parts with PBR skin, hair, eyes and outfits; 43 retargeted CC0 Mesh2Motion clips. Swappable pipeline for licensed models later (`docs/CHARACTER_PIPELINE.md`). Stylised fallback kept (Settings > Graphics).
2. THE FINAL NOTE: optional cinematic finisher after the match-deciding K.O. (Phantom: spotlight and rose; Empress: throne and wall of sound). Skippable, reduced-motion aware, shown on the Results screen.
3. Button remapping for both keyboards and controllers with swap-on-conflict, saved to settings.
4. The Recording Studio arena (stage 2) with stage preview on character select.
5. Phantom redesign (no hat, no single glove, "Crescent Kick") and new locked roster names.

## Next milestone
1. Character quality pass: hand-authored hair cards, cloth wrinkles, facial blend shapes and expressions, and a dedicated hit-reaction/fight-specific mocap set (the CC0 library has no fighting-game-specific clips for some moves).
2. Combo challenges and frame-advantage display in Training.
3. Bundle size: switch to Babylon deep imports to cut the bundle.
4. Third arena (The Main Stage).

## Phase 5
Four more original fighters (Flashpoint, Landslide, Volta, Smokescreen, from the original 24-fighter roster plan), Arcade ladder with THE EXECUTIVE boss, unlockables in The Vault, developer control center (balance editor with JSON export).

## Phase 6-7 (only after approval)
Private test deployment, feedback, balancing; then licensing, story mode, online (rollback netcode: the sim is already deterministic and input-driven, which is the prerequisite), native engine evaluation.
