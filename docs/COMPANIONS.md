# Companion assists

A fighter can have a **companion** (for example a pet) that runs in for an assist attack, sometimes
joins the round-one entrance, and celebrates a match win beside its owner. The companion is never a
fighter: it has no health, no hurtbox and cannot be hit, targeted, thrown or caught in a Power Clash.

## How it works

| Part | Where |
| --- | --- |
| Input: Down + Special + Throw (`MoveMap.assist`) | `src/combat/simulation.ts` (`readAbility`) |
| Call move (startup, recovery, `cooldown`, optional `voice`) | the fighter's move data |
| The companion's attack: a projectile with `companion: { spawnBehind, followUp }` | `ProjectileData` in `src/combat/types.ts` |
| Damage as a share of the target's max health (`damageFrac`) | `applyStrike` |
| Owner follow-up on a clean hit (`followUp` move, `companionChain: true`) | `simulation.ts` projectile hits |
| Events `companion` (`enter`, `hit`, `blocked`) | `SimEvent` |
| Sprite, energy glow and trail, leap, rebound, celebration, exit, entrance, victory | `src/effects/companionFx.ts` |
| Whistle, footsteps, bark (synthesised) | `src/audio/audioEngine.ts` |
| Profile badge, HUD cooldown chip, touch button | `src/ui/CompanionBadge.tsx`, `Hud.tsx`, `TouchControls.tsx` |
| "Won with the companion" achievements | `wonWithCompanion` in `src/progression/progression.ts` |

Two companion styles exist (`CompanionProfile.style`):

- **pounce** (default): runs in along the floor (side-profile sprite), leaps and meets the target at chest
  height when the hit lands, drops back, celebrates and runs off. Enters entrances and victories on foot.
- **blast**: streaks in as a see-through, stretched figure inside lightning, jumps with two spins, fires an
  energy beam and floor shockwaves at range (a wide projectile box makes the hit land at range), lands in a
  crouch, waits for the owner's follow-up, then flashes over for a fist bump and vanishes in a flash.
  Entrances and victories use a flash in. Colours come from `energy` (`crimson` or `electric`).

`MoveData.shout` shows the caller's line as an on-screen quote when the call starts.

Counterplay: the call has a long startup (it can be hit), the companion runs along the ground (jump it)
and it can be blocked (no follow-up then). One companion on screen at a time, and the cooldown blocks
repeats.

## Rendering today and what is still needed

Companions are drawn as camera-facing cut-out sprites (a side-on run pose and a front-facing standing
pose) moved procedurally: running bob, leap arc, landing hop, a body wiggle for the tail wag, and a lean
for the victory head rub. This keeps the look of the reference art exactly, but it is not animation.

To replace the sprites with a full 3D companion, these assets are needed:

1. A rigged 3D model built from the reference (realistic proportions, same fur colours and markings).
2. Animation clips: run cycle, sprint start, leap/attack, landing, bark (head and jaw), tail wag
   (tail bones), sit/idle with breathing, look-up for a head rub, and run-off.
3. Owner animations: whistle (hand to mouth), point/command, and a crouching head rub with a hand
   contact point.
4. Audio: real recordings of the companion (the current bark is a synthesised stand-in).
5. For a blast-style companion: run, jump, spin, energy release, landing, fist bump and idle clips, plus the
   owner's fist-bump clip. Today one standing/crouching image is scaled and flipped to suggest a spin.

## Ultimates with companion support

A fighter can also have an **ultimate** (`moveMap.ultimate`, a move with `ultimate: true`), and a companion can
take part in it as untargetable energy support (`companion.support = 'ultimate'`) instead of being a called-in assist.

- **Input:** Super + Special together. Needs a completely full meter (`METER_MAX`), uses all of it, once per round
  (`Simulation.ultimateReady`). A HUD indicator with the move's name lights up for both players when it is ready,
  so the opponent can respect it. Phones get a dedicated button. Training mode: *Fill meter* (F3 or the panel
  button), and the ultimate is usable again after each combo.
- **Counterplay:** the activation is followed by an ordinary opening strike with no invulnerability. It can be
  blocked (very unsafe), jumped, stuffed or whiffed; only a clean hit starts the cinematic. The meter is spent either way.
- **Cinematic:** a chain of moves tagged with `cine` (`strike`, `summon`, `absorb`, `aerial`, `slam`). The opening
  strike's `hold` locks the defender (no mashing, no juggle physics); `lift` raises or lowers the attacker over a move
  and the held defender is carried along. The round clock pauses while it plays. It is all sim data, so it is
  deterministic and testable.
- **Visuals** (`src/effects/ultimateFx.ts`) are driven by the attacker's current `cine` stage and frame: arena tint
  and dimmed lights, lightning bolts, a portal, the companion stepping out and raising both hands, an energy sphere
  that flies into the fighter, flames and crackling lightning around the fighter, a big shockwave with floor cracks
  and a flash, and camera framings that hand back to the fight camera. Reduced flashing and the cinematic-camera
  setting are respected.
- **Companion art:** `companion.rig` is a flat cut-out (a body without arms plus each arm, turning at its shoulder).
  A rigged 3D model with real step-through, hands-up and hand-off animations would replace it.
- **Achievement:** with ultimate support, `companion.achievement` is earned by winning a match in which the ultimate landed.
