import { useState } from 'react';
import { app } from '../../engine/gameApp';
import { useMenuNav } from '../hooks';
import { Portrait } from '../Portrait';
import { pickLine } from '../../game-modes/matchSession';
import { CREATOR_PACK } from '../../data/fighters/creator';

export function Results({ onCharacterSelect }: { onCharacterSelect: () => void }) {
  const s = app.session!;
  const w = s.sim.matchWinner;
  const [i, setI] = useState(0);
  const run = app.arcade;
  const lastRung = !!run && run.index >= run.stages.length - 1;
  const items = run
    ? w === 0
      ? lastRung
        ? [{ label: 'FINISH', act: () => app.go('arcade') }]
        : [
            { label: 'NEXT FIGHT', act: () => app.arcadeNext() },
            { label: 'QUIT ARCADE', act: () => app.go('menu') },
          ]
      : [
          { label: 'CONTINUE', act: () => app.arcadeRetry() },
          { label: 'QUIT ARCADE', act: () => app.go('menu') },
        ]
    : [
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
  const title = run && w === 0 && lastRung ? 'ARCADE CLEAR' : w === null ? 'DRAW GAME' : s.opts.mode === 'cpu' ? (w === 0 ? 'YOU WIN' : 'YOU LOSE') : `PLAYER ${w + 1} WINS`;
  const me = s.sim.fighters[0].stats;
  const [lineSeed] = useState(() => (s.opts.seed ?? 0) + s.sim.frame);
  const victoryLine = pickLine(winner?.def.quotes?.victory, lineSeed);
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
          {run && <div className="results-sub" data-testid="results-arcade">ARCADE · FIGHT {run.index + 1} OF {run.stages.length}{w === 0 ? '' : ' · CONTINUE TO TRY AGAIN'}</div>}
          {winner && s.finale.performed && (
            <div className="results-finale" data-testid="results-final-note">
              {s.finale.script ? `DONE DIRTY · ${s.finale.script.slot === 'stage' ? 'STAGE FINALE · ' : ''}${s.finale.script.name.toUpperCase()}` : 'DONE DIRTY'}
            </div>
          )}
          {winner && victoryLine && <div className="results-quote">“{victoryLine}”</div>}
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
                +{app.lastResult.earned} CROWN POINTS
              </div>
            )}
            {app.lastResult?.achievement && (
              <div className="unlock-note achievement-note" data-testid="achievement-note">
                SECRET ACHIEVEMENT UNLOCKED: {app.lastResult.achievement.name.toUpperCase()}
                <small>{app.lastResult.achievement.desc}</small>
              </div>
            )}
            {app.lastResult?.unlock && CREATOR_PACK && (
              <div className="unlock-note" data-testid="unlock-note">
                {app.lastResult.unlock === 'streak' && `${CREATOR_PACK.unlock.challengeName.toUpperCase()}: ${app.progress.creator.streak} / ${CREATOR_PACK.unlock.streak} WINS`}
                {app.lastResult.unlock === 'challengeDone' && `${CREATOR_PACK.unlock.challengeName.toUpperCase()} COMPLETE · ${CREATOR_PACK.unlock.exhibitionName.toUpperCase()} IS OPEN: PICK THE ??? TILE AS YOUR CPU OPPONENT`}
                {app.lastResult.unlock === 'unlocked' && `${CREATOR_PACK.legendary.name} UNLOCKED · NOW PLAYABLE`}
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
