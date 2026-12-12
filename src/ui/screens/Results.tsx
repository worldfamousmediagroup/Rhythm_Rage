import { useState } from 'react';
import { app } from '../../engine/gameApp';
import { useMenuNav } from '../hooks';
import { Portrait } from '../Portrait';

export function Results({ onCharacterSelect }: { onCharacterSelect: () => void }) {
  const s = app.session!;
  const w = s.sim.matchWinner;
  const [i, setI] = useState(0);
  const items = [
    { label: 'REMATCH', act: () => app.rematch() },
    { label: 'CHARACTER SELECT', act: onCharacterSelect },
    { label: 'MAIN MENU', act: () => app.go('menu') },
  ];
  useMenuNav({
    up: () => setI((x) => (x + items.length - 1) % items.length),
    down: () => setI((x) => (x + 1) % items.length),
    confirm: () => items[i].act(),
  });
  const winner = w === null ? null : s.sim.fighters[w];
  const title = w === null ? 'DRAW GAME' : s.opts.mode === 'cpu' ? (w === 0 ? 'YOU WIN' : 'YOU LOSE') : `PLAYER ${w + 1} WINS`;
  const me = s.sim.fighters[0].stats;
  return (
    <div className="overlay results" data-testid="results">
      <div className="results-box">
        {winner && (
          <div className="results-portrait">
            <Portrait id={winner.def.id} />
          </div>
        )}
        <div className="results-main">
          <div className="results-title" data-testid="results-title">
            {title}
          </div>
          {winner && <div className="results-sub">{winner.def.name} · THE CROWN IS YOURS</div>}
          {winner && s.finale.performed && (
            <div className="results-finale" data-testid="results-final-note">
              FINISHED WITH THE FINAL NOTE
            </div>
          )}
          <div className="results-stats">
            <div>
              ROUNDS <b>{s.sim.fighters[0].wins} – {s.sim.fighters[1].wins}</b>
            </div>
            <div>
              P1 HITS <b>{me.hits}</b>
            </div>
            <div>
              P1 BEST COMBO <b>{me.maxCombo}</b>
            </div>
            <div>
              P1 DAMAGE <b>{me.damageDealt}</b>
            </div>
            <div>
              SPECIALS / SUPERS <b>{me.specials} / {me.supers}</b>
            </div>
            {app.lastResult && (
              <div className="pp">
                +{app.lastResult.earned} PLATINUM POINTS
              </div>
            )}
          </div>
          <ul className="menu-list">
            {items.map((it, k) => (
              <li key={it.label} className={`menu-item ${k === i ? 'active' : ''}`} onMouseEnter={() => setI(k)} onClick={it.act} data-testid={`results-${it.label.toLowerCase().replace(/\s+/g, '-')}`}>
                <span className="menu-label">{it.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
