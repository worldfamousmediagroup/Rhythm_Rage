# Roadmap

## Status (milestone 1, Phases 1-2)
Done: project foundation, 60 Hz deterministic sim, rendering, input (keyboard + gamepad), main menu, character select, The Underground arena, two original fighters (The Phantom, The Empress), movement, attacks, blocking (high/low), throws + techs, specials, supers, Rhythm Meter + on-beat bonus, Rage Mode, hit detection, health, rounds, timer, KO/timeout/draw/double KO, CPU opponent (5 levels), pause, rematch, training mode, local versus, settings, local progression.

## Next milestone (Phase 3-4)
1. Replace placeholder fighters with production GLB models and animations (see ASSET_REQUIREMENTS.md).
2. THE FINAL NOTE finishing move system (cinematic finisher after the deciding round).
3. Full control remapping UI (data model already in `src/input/bindings.ts`).
4. Combo challenges and frame-advantage display in Training.
5. The Recording Studio arena.
6. Bundle size: switch to Babylon deep imports to cut the ~1.7 MB gzip bundle.

## Phase 5
Four more original fighters (Flashpoint, Landslide, Volta, Smokescreen, from the original 24-fighter roster plan), Arcade ladder with THE EXECUTIVE boss, unlockables in The Vault, developer control center (balance editor with JSON export).

## Phase 6-7 (only after approval)
Private test deployment, feedback, balancing; then licensing, story mode, online (rollback netcode: the sim is already deterministic and input-driven, which is the prerequisite), native engine evaluation.
