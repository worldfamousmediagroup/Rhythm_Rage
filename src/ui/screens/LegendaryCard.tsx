import type { FighterDef } from '../../combat/types';
import type { CreatorPack } from '../../data/fighters/creator';
import type { CreatorProgress } from '../../progression/progression';
import { ARENAS } from '../../data/arenas';
import { DIFFICULTIES } from '../../ai/cpu';
import { CompanionBadge } from '../CompanionBadge';

/** Premium select-screen card for the legendary creator fighter (locked, exhibition and unlocked states). */
export function LegendaryCard({ pack, def, unlocked, exhibition, progress, costume, onCostume }: {
  pack: CreatorPack;
  def: FighterDef | null;
  unlocked: boolean;
  exhibition: boolean;
  progress: CreatorProgress;
  costume: number;
  onCostume: (i: number) => void;
}) {
  const base = import.meta.env.BASE_URL;
  const known = unlocked || progress.challengeDone;
  const d = def ?? pack.legendary;
  const arena = ARENAS.find((a) => a.id === d.homeArena);
  const specials = ['specialP', 'specialK', 'specialPB', 'specialKB', 'exP', 'exK', 'counterP', 'abilityHeal', 'abilityBuff', 'super']
    .map((k) => d.moveMap[k as keyof typeof d.moveMap])
    .filter((id): id is string => !!id && !!d.moves[id])
    .map((id) => d.moves[id].name);
  return (
    <div className="legend-card" data-testid="legend-card">
      <div className="lc-glow" />
      {known ? (
        <>
          <img className="lc-crown" src={base + (d.finalNote?.emblem ?? '')} alt="" draggable={false} />
          <div className="lc-name">{d.name}</div>
          <div className="lc-alias">{d.alias?.toUpperCase()}</div>
          <div className="lc-title">{d.title.toUpperCase()}</div>
          <div className="lc-ovr">
            <span>{pack.card.classification}</span>
          </div>
          <div className="lc-status" data-testid="legend-status">
            {unlocked
              ? `UNLOCKED · ${d.legend ? 'LEGENDARY' : 'COMPETITIVE'} CONFIGURATION`
              : exhibition
                ? `${pack.unlock.exhibitionName.toUpperCase()}: PICK HIM AS YOUR CPU OPPONENT AND WIN`
                : `${pack.unlock.exhibitionName.toUpperCase()} OPEN · CHOOSE HIM AS THE CPU OPPONENT (PLAY NOW)`}
          </div>
          <div className="lc-cols">
            <div className="lc-ratings">
              {Object.entries(d.ratings?.attributes ?? {}).map(([k, v]) => (
                <div key={k} className="lc-r">
                  <span>{k.toUpperCase()}</span>
                  <i style={{ width: `${Math.min(100, v)}%` }} />
                </div>
              ))}
            </div>
            <div className="lc-info">
              <div>
                {pack.card.heightLabel} · {pack.card.weightLabel} · {pack.card.colors}
              </div>
              <div className="lc-style">{d.style}</div>
              <p>{d.bio}</p>
              <div className="lc-moves">
                <b>SIGNATURE MOVES</b> {specials.join(' · ')}
              </div>
              {d.rageMode && (
                <div className="lc-moves">
                  <b>OVERTHROW</b> {d.rageMode.name} · <b>FINISHER</b> {d.finalNote?.name}
                </div>
              )}
              {arena && (
                <div className="lc-moves">
                  <b>HOME ARENA</b> {arena.name}
                </div>
              )}
              {d.companion && <CompanionBadge c={d.companion} />}
              <div className="lc-costumes">
                {d.costumes.map((c, ci) => (
                  <button key={c.id} className={`costume-btn ${costume === ci ? 'on' : ''}`} onClick={() => onCostume(ci)}>
                    {c.name}
                  </button>
                ))}
                <span className="hint"> (C to cycle)</span>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="lc-name">???</div>
          <div className="lc-title">SECRET LEGENDARY FIGHTER</div>
          <div className="lc-status" data-testid="legend-status">LOCKED</div>
          <ol className="lc-steps">
            {pack.unlock.futureSteps.map((s) => (
              <li key={s} className="future">{s} (coming in a later build)</li>
            ))}
            <li>
              {pack.unlock.challengeName}: win {pack.unlock.streak} Play Now matches in a row on {DIFFICULTIES[pack.unlock.minDifficulty]?.name ?? 'Hard'} or
              higher · <b>{progress.streak} / {pack.unlock.streak}</b>
            </li>
            <li>{pack.unlock.exhibitionName}: defeat the legend himself</li>
          </ol>
        </>
      )}
    </div>
  );
}
