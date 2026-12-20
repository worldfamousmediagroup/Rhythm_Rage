import { useEffect, useState } from 'react';
import { app } from '../../engine/gameApp';
import { useMenuNav } from '../hooks';
import { CREATOR_PACK, creatorUnlocked } from '../../data/fighters/creator';
import { DIFFICULTIES } from '../../ai/cpu';
import { applyLegendTuning, loadLegendTuning, saveLegendTuning, tuningOf, TUNING_KEYS, type LegendTuning } from '../../dev/legendTuning';
import { EMPTY_PROGRESS } from '../../progression/progression';

/**
 * OWNER PANEL: the creator fighter's control room. Compiled only into dev builds and the owner's
 * private build (VITE_OWNER_TOOLS=true); see src/dev/ownerTools.ts.
 */
export default function OwnerPanel({ onBack }: { onBack: () => void }) {
  useMenuNav({ back: onBack });
  const [tuning, setTuning] = useState<Partial<LegendTuning>>(() => loadLegendTuning());
  const [, force] = useState(0);
  const [theme, setTheme] = useState<'checking' | 'found' | 'missing' | 'none'>('checking');
  const pack = CREATOR_PACK;

  useEffect(() => {
    const url = pack?.theme?.url;
    if (!url) return setTheme('none');
    fetch(import.meta.env.BASE_URL + url, { method: 'HEAD' })
      .then((r) => setTheme(r.ok ? 'found' : 'missing'))
      .catch(() => setTheme('missing'));
  }, [pack]);

  if (!pack) {
    return (
      <div className="panel-screen owner" data-testid="owner-panel">
        <div className="panel-header">
          <span className="panel-title">OWNER PANEL</span>
        </div>
        <p>No creator fighter is installed in this build (src/private/creator.ts is missing).</p>
        <div className="panel-footer">
          <button className="back-btn" onClick={onBack}>BACK</button>
        </div>
      </div>
    );
  }

  const p = app.progress;
  const unlocked = creatorUnlocked(p.unlocks);
  const mode = p.creator.mode;
  const base = tuningOf(pack.legendary);
  const tuned = applyLegendTuning(pack.legendary, tuning);
  const set = (k: keyof LegendTuning, v: number) => {
    const next = { ...tuning, [k]: v };
    setTuning(next);
    saveLegendTuning(next);
  };
  const resetTuning = () => {
    setTuning({});
    saveLegendTuning({});
  };
  const update = (patch: Partial<typeof p>) => {
    app.setProgress({ ...p, ...patch });
    force((n) => n + 1);
  };
  const status = unlocked
    ? 'UNLOCKED'
    : p.creator.challengeDone
      ? `${pack.unlock.exhibitionName.toUpperCase()} OPEN`
      : `LOCKED · ${pack.unlock.challengeName.toUpperCase()} ${p.creator.streak} / ${pack.unlock.streak}`;

  return (
    <div className="panel-screen owner" data-testid="owner-panel">
      <div className="panel-header">
        <span className="panel-title">OWNER PANEL · {pack.legendary.name}</span>
        <span className="hint"> owner build only · saved on this device · applied when a match starts</span>
      </div>
      <div className="owner-body">
        <section>
          <h4>AVAILABILITY</h4>
          <div className="owner-status" data-testid="owner-status">{status}</div>
          <div className="owner-row">
            <button className="chip" data-testid="owner-unlock" disabled={unlocked} onClick={() => update({ unlocks: { ...p.unlocks, [pack.id]: true } })}>
              UNLOCK NOW
            </button>
            <button
              className="chip"
              data-testid="owner-relock"
              onClick={() => {
                update({ unlocks: { ...p.unlocks, [pack.id]: false }, creator: { ...EMPTY_PROGRESS.creator, mode } });
              }}
            >
              LOCK AGAIN + RESET UNLOCK PROGRESS
            </button>
          </div>
          <h4>UNLOCK REQUIREMENTS</h4>
          <ol className="owner-steps">
            {pack.unlock.futureSteps.map((s) => (
              <li key={s} className="future">{s} <i>(not in this build yet, not required)</i></li>
            ))}
            <li>
              {pack.unlock.challengeName}: win {pack.unlock.streak} Play Now matches in a row on {DIFFICULTIES[pack.unlock.minDifficulty]?.name ?? 'Hard'} or higher
            </li>
            <li>{pack.unlock.exhibitionName}: defeat {pack.legendary.name} as your CPU opponent</li>
          </ol>
          <h4>CONFIGURATION</h4>
          <div className="owner-row">
            {(['legendary', 'competitive'] as const).map((m) => (
              <button key={m} className={`chip ${mode === m ? 'on' : ''}`} data-testid={`owner-mode-${m}`} onClick={() => update({ creator: { ...p.creator, mode: m } })}>
                {m.toUpperCase()}
              </button>
            ))}
          </div>
          <p className="owner-note">
            Legendary: full modifiers, Beautiful Scars, recovery and power-up abilities, 12 s Overthrow Mode. Competitive: standard health, damage,
            speed and meter, no legendary abilities, standard Overthrow Mode. Any future ranked or online mode must use Competitive.
          </p>
          <h4>ASSETS</h4>
          <div className="owner-assets">
            <div>Costumes: {pack.legendary.costumes.map((c) => c.name).join(' · ')} (all available)</div>
            <div>
              Theme music “{pack.theme?.name ?? '—'}”:{' '}
              {theme === 'found' ? 'owner file installed, plays in his fights' : theme === 'checking' ? 'checking…' : 'no file supplied yet, his fights use the regular fight music'}
            </div>
            <div>Voice: {pack.card.voiceNote}</div>
          </div>
        </section>
        <section>
          <h4>LEGENDARY TUNING</h4>
          {TUNING_KEYS.map((k) => {
            const v = tuning[k.key] ?? base[k.key];
            return (
              <label key={k.key} className="owner-slider">
                <span>{k.label}</span>
                <input type="range" min={k.min} max={k.max} step={k.step} value={v} onChange={(e) => set(k.key, +e.target.value)} data-testid={`owner-${k.key}`} />
                <b>
                  {v}
                  {k.unit}
                </b>
              </label>
            );
          })}
          <div className="owner-preview">
            Health {tuned.physics.maxHealth} · Damage ×{tuned.legend?.damageMul.toFixed(2)} · Takes {Math.round((1 - (tuned.legend?.damageReduction ?? 0)) * 100)}% ·
            Overthrow {Math.round((tuned.rageMode?.frames ?? 0) / 60)} s
          </div>
          <button className="chip" data-testid="owner-reset" onClick={resetTuning}>
            RESET TO DEFAULT SETTINGS
          </button>
        </section>
      </div>
      <div className="panel-footer">
        <button className="back-btn" onClick={onBack}>BACK</button>
      </div>
    </div>
  );
}
