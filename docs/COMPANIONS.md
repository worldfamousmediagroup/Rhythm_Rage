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
