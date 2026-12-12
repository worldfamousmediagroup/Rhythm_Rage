import type { FighterDef } from '../../combat/types';
import { useMenuNav } from '../hooks';

const INPUTS: [keyof FighterDef['moveMap'], string][] = [
  ['lp', 'LP'], ['hp', 'HP'], ['lk', 'LK'], ['hk', 'HK'],
  ['crLp', '↓ + LP'], ['crLk', '↓ + LK'], ['crHp', '↓ + HP (anti-air)'], ['crHk', '↓ + HK (sweep)'],
  ['fHp', '→ + HP (overhead)'],
  ['jLp', 'Air LP'], ['jHp', 'Air HP'], ['jLk', 'Air LK'], ['jHk', 'Air HK'],
  ['throw', 'THROW (close)'],
  ['specialP', 'SPECIAL + Punch'], ['specialK', 'SPECIAL + Kick'], ['super', 'SUPER (2 meter levels)'],
];

export function MoveList({ def, onBack }: { def: FighterDef; onBack: () => void }) {
  useMenuNav({ back: onBack, confirm: onBack });
  return (
    <div className="pause-box wide movelist" data-testid="move-list">
      <div className="pause-title">{def.name} · MOVE LIST</div>
      <table>
        <thead>
          <tr>
            <th>MOVE</th>
            <th>INPUT</th>
            <th>STARTUP</th>
            <th>ACTIVE</th>
            <th>RECOVERY</th>
            <th>DMG</th>
            <th>HITS</th>
          </tr>
        </thead>
        <tbody>
          {INPUTS.map(([k, input]) => {
            const m = def.moves[def.moveMap[k]];
            if (!m) return null;
            return (
              <tr key={k} className={m.kind === 'special' || m.kind === 'super' ? 'special' : ''}>
                <td>{m.name}</td>
                <td>{input}</td>
                <td>{m.startup}</td>
                <td>{m.active}</td>
                <td>{m.recovery}</td>
                <td>{m.projectile ? m.projectile.damage : m.damage}</td>
                <td>{m.level.toUpperCase()}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="hint">Rage Mode: BLOCK + SUPER at 30% health or less with 1 meter level (once per round). Dash: double-tap forward/back.</div>
      <button className="back-btn" onClick={onBack}>
        BACK
      </button>
    </div>
  );
}
