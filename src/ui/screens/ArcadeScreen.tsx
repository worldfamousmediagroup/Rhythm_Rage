import { useState } from 'react';
import { app } from '../../engine/gameApp';
import { useMenuNav } from '../hooks';
import { Portrait } from '../Portrait';
import { ROSTER } from '../../data/fighters';
import { ARENAS } from '../../data/arenas';
import { DIFFICULTIES } from '../../ai/cpu';
import { ENCORE_ARCADE_WINS } from '../../game-modes/arcade';

/** The Arcade ladder: shown before every fight, and as the ending once the boss is beaten. */
export function ArcadeScreen() {
  const run = app.arcade;
  const fighter = app.arcadeFighter;
  const [i, setI] = useState(0);
  const cleared = run?.state === 'cleared';
  const items = cleared
    ? [{ label: 'MAIN MENU', act: () => app.go('menu') }]
    : [
        { label: run && run.stages[run.index]?.boss ? 'FACE THE EXECUTIVE' : 'FIGHT', act: () => app.arcadeFight() },
        { label: 'QUIT ARCADE', act: () => app.go('menu') },
      ];
  useMenuNav({
    up: () => setI((x) => (x + items.length - 1) % items.length),
    down: () => setI((x) => (x + 1) % items.length),
    left: () => setI((x) => (x + items.length - 1) % items.length),
    right: () => setI((x) => (x + 1) % items.length),
    confirm: () => items[Math.min(i, items.length - 1)].act(),
    back: () => app.go('menu'),
  });
  if (!run || !fighter) return null;
  const record = app.progress.arcade[run.fighter] ?? { wins: 0, clears: 0 };
  const name = (id: string) => ROSTER.find((r) => r.id === id)?.name ?? id;
  const next = run.stages[run.index];
  return (
    <div className="panel-screen arcade-screen" data-testid="arcade-ladder">
      <div className="panel-header">
        <div className="panel-title">ARCADE</div>
        <div className="arcade-fighter">
          {fighter.name} · {cleared ? 'LADDER CLEARED' : `FIGHT ${run.index + 1} OF ${run.stages.length}`}
        </div>
      </div>
      <div className="panel-body">
        {cleared && (
          <div className="arcade-ending" data-testid="arcade-cleared">
            <div className="arcade-ending-title">THE CROWN IS YOURS</div>
            <p>
              {fighter.name} beat all {run.stages.length} rivals{run.continues ? ` using ${run.continues} continue${run.continues > 1 ? 's' : ''}` : ' without a single continue'}.
            </p>
          </div>
        )}
        <div className="arcade-ladder">
          {run.stages.map((st, k) => {
            const beaten = k < run.index || cleared || (k === run.index && run.state === 'won');
            const current = k === run.index && !cleared;
            const hidden = st.boss && k > run.index;
            return (
              <div key={k} className={`arcade-rung ${beaten ? 'beaten' : ''} ${current ? 'current' : ''} ${st.boss ? 'boss' : ''}`} data-testid={`arcade-rung-${k}`}>
                <div className="arcade-rung-n">{st.boss ? 'BOSS' : k + 1}</div>
                <div className="arcade-rung-art">{hidden ? <div className="random-tile">?</div> : <Portrait id={st.opponent} />}</div>
                <div className="arcade-rung-name">{hidden ? '???' : name(st.opponent)}</div>
                <div className="arcade-rung-meta">
                  {DIFFICULTIES[st.difficulty]?.name} · {ARENAS.find((a) => a.id === st.arena)?.name ?? st.arena}
                </div>
                {beaten && <div className="arcade-rung-state">✓ BEATEN</div>}
                {current && <div className="arcade-rung-state next">NEXT</div>}
              </div>
            );
          })}
        </div>
        {!cleared && next && (
          <p className="arcade-next" data-testid="arcade-next">
            Next: <b>{next.boss ? 'THE EXECUTIVE' : name(next.opponent)}</b> on {ARENAS.find((a) => a.id === next.arena)?.name}, {DIFFICULTIES[next.difficulty]?.name} difficulty.
            {next.boss && ' Final boss: more health and harder hits. His own kit is not built yet, so he fights as a stand-in on Titan Soul’s moves and body.'}
          </p>
        )}
        <p className="hint">
          {fighter.name} Arcade record: {record.wins} fights won, {record.clears} ladder{record.clears === 1 ? '' : 's'} cleared. Encore Final Judgment progress: {Math.min(record.wins, ENCORE_ARCADE_WINS)} / {ENCORE_ARCADE_WINS} Arcade wins (the Encore itself is not built yet).
          {run.continues > 0 && ` Continues used this run: ${run.continues}.`}
        </p>
        <ul className="menu-list arcade-menu">
          {items.map((it, k) => (
            <li key={it.label} className={`menu-item ${k === i ? 'active' : ''}`} onMouseEnter={() => setI(k)} onClick={it.act} data-testid={`arcade-${it.label.toLowerCase().replace(/\s+/g, '-')}`}>
              <span className="menu-label">{it.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
