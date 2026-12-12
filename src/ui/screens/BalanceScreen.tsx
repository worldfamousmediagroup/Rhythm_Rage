import { useState } from 'react';
import { PLAYABLE } from '../../data/fighters';
import { BALANCE_KEYS, applyBalance, loadBalance, saveBalance, type BalanceOverride, type BalanceTable } from '../../dev/balance';
import { useMenuNav } from '../hooks';
import type { FighterStats } from '../../combat/types';

/**
 * DEVELOPER-ONLY balancing tool. Only reachable in `npm run dev` builds: the menu entry and this
 * module are behind import.meta.env.DEV, so production and artifact builds do not contain it.
 * Overrides live in localStorage and are applied when a match starts.
 */
export default function BalanceScreen({ onBack }: { onBack: () => void }) {
  const [table, setTable] = useState<BalanceTable>(() => loadBalance());
  const [i, setI] = useState(0);
  const def = PLAYABLE[i];
  const o: BalanceOverride = table[def.id] ?? {};
  useMenuNav({ back: onBack, left: () => setI((x) => (x + PLAYABLE.length - 1) % PLAYABLE.length), right: () => setI((x) => (x + 1) % PLAYABLE.length) });
  const set = (patch: BalanceOverride) => {
    const next = { ...table, [def.id]: { ...o, ...patch, stats: { ...o.stats, ...patch.stats } } };
    setTable(next);
    saveBalance(next);
  };
  const reset = () => {
    const next = { ...table };
    delete next[def.id];
    setTable(next);
    saveBalance(next);
  };
  const tuned = applyBalance(def, o);
  const statKeys: (keyof FighterStats)[] = ['power', 'speed', 'defense', 'technique', 'agility', 'special'];
  return (
    <div className="panel-screen balance" data-testid="balance-screen">
      <div className="panel-header">
        <span className="panel-title">DEV · BALANCING</span>
        <span className="hint"> development builds only · saved locally · applied at the start of each match</span>
      </div>
      <div className="bal-body">
        <div className="bal-fighters">
          {PLAYABLE.map((p, k) => (
            <button key={p.id} className={k === i ? 'on' : ''} onClick={() => setI(k)}>
              {p.name}
              {table[p.id] ? ' *' : ''}
            </button>
          ))}
        </div>
        <div className="bal-grid">
          <h4>RATINGS (1-10, display and AI only)</h4>
          {statKeys.map((k) => (
            <label key={k}>
              <span>{k.toUpperCase()}</span>
              <input type="range" min={1} max={10} step={1} value={o.stats?.[k] ?? def.stats[k]} onChange={(e) => set({ stats: { [k]: +e.target.value } })} />
              <b>{o.stats?.[k] ?? def.stats[k]}</b>
            </label>
          ))}
          <h4>TUNING</h4>
          {BALANCE_KEYS.map((b) => {
            const v = (o[b.key] as number | undefined) ?? b.base;
            return (
              <label key={b.key}>
                <span>{b.label}</span>
                <input type="range" min={b.min} max={b.max} step={b.step} value={v} onChange={(e) => set({ [b.key]: +e.target.value })} data-testid={`bal-${b.key}`} />
                <b>{Number.isInteger(b.step) ? v : v.toFixed(2)}</b>
              </label>
            );
          })}
        </div>
        <div className="bal-preview">
          <h4>RESULT</h4>
          <div>Health: {tuned.physics.maxHealth}</div>
          <div>Walk: {tuned.physics.walkForward.toFixed(3)} · Dash: {tuned.physics.dashSpeed.toFixed(3)}</div>
          <div>Jump velocity: {tuned.physics.jumpVelocity.toFixed(3)}</div>
          <div>Heavy punch: {tuned.moves.hp.damage} dmg, {tuned.moves.hp.recovery}f recovery</div>
          <div>Super: {tuned.moves.super.damage}{tuned.moves.super.hits ? `×${tuned.moves.super.hits}` : ''} dmg, cost {tuned.moves.super.meterCost}</div>
          <button className="chip" onClick={reset}>
            RESET {def.name}
          </button>
        </div>
      </div>
      <div className="panel-footer">
        <button className="back-btn" onClick={onBack}>
          BACK
        </button>
      </div>
    </div>
  );
}
