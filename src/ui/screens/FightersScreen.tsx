import { CompanionBadge } from '../CompanionBadge';
import { hasAchievement } from '../../progression/progression';
import { useEffect, useState } from 'react';
import { app } from '../../engine/gameApp';
import { useMenuNav } from '../hooks';
import { ROSTER, PLAYABLE } from '../../data/fighters';
import { Portrait } from '../Portrait';
import { Stats } from './CharacterSelect';
import { MoveList } from './MoveList';
import { creatorUnlocked } from '../../data/fighters/creator';

export function FightersScreen({ onBack }: { onBack: () => void }) {
  const [i, setI] = useState(0);
  const [moves, setMoves] = useState(false);
  // the creator stays hidden here until unlocked
  const shown = (f: (typeof ROSTER)[number]) => (f.creator && !creatorUnlocked(app.progress.unlocks) ? { ...f, def: undefined } : f);
  const r = shown(ROSTER[i]);
  const nameOf = (f: (typeof ROSTER)[number]) => (f.secret && !(f.creator && f.def) ? '???' : f.name);
  useEffect(() => {
    if (r.def) {
      const other = PLAYABLE.find((p) => p.id !== r.def!.id) ?? r.def;
      app.previewFighters(r.def, 0, other, 0);
    }
  }, [r]);
  useMenuNav(
    {
      left: () => setI((x) => (x + ROSTER.length - 1) % ROSTER.length),
      right: () => setI((x) => (x + 1) % ROSTER.length),
      up: () => setI((x) => (x + ROSTER.length - 1) % ROSTER.length),
      down: () => setI((x) => (x + 1) % ROSTER.length),
      confirm: () => r.def && setMoves(true),
      back: onBack,
    },
    !moves,
  );
  return (
    <div className="panel-screen fighters" data-testid="fighters-screen">
      <div className="panel-header">
        <span className="panel-title">FIGHTERS</span>
      </div>
      <div className="fighters-body">
        <div className="fighters-list">
          {ROSTER.map(shown).map((f, k) => (
            <div key={f.id} className={`fl-item ${k === i ? 'on' : ''} ${f.def ? '' : 'locked'}`} onClick={() => setI(k)}>
              <Portrait id={f.id} locked={!f.def} />
              <span>{nameOf(f)}</span>
            </div>
          ))}
        </div>
        <div className="fighter-detail">
          <div className="info-name">{nameOf(r)}</div>
          {r.def ? (
            <>
              <div className="info-style">
                {r.def.title} · {r.def.style}
              </div>
              <p className="bio">{r.def.bio}</p>
              <div className="info-sig">
                SIGNATURE SUPER: <b>{r.def.signature}</b>
              </div>
              {r.def.companion && (
                <CompanionBadge c={r.def.companion} achieved={!!r.def.companion.achievement && hasAchievement(app.progress, r.def.companion.achievement.id)} />
              )}
              <Stats stats={r.def.stats} />
              <button className="chip" onClick={() => setMoves(true)}>
                VIEW MOVE LIST
              </button>
            </>
          ) : (
            <>
              <div className="info-style">{r.creator ? 'Secret legendary fighter' : r.secret ? 'Secret final boss' : r.archetype}</div>
              {!r.secret && (
                <div className="info-sig">
                  SUPER: <b>{r.superName}</b>
                </div>
              )}
              <p className="bio">
                {r.creator
                  ? 'A secret legendary fighter. Unlock him to see his profile.'
                  : r.secret
                  ? 'An unlockable final boss. Locked in this build.'
                  : 'This original fighter is designed but not playable yet. Fighters unlock here once their full move set has been built and tested.'}
              </p>
            </>
          )}
        </div>
      </div>
      {moves && r.def && (
        <div className="overlay">
          <MoveList def={r.def} onBack={() => setMoves(false)} />
        </div>
      )}
      <div className="panel-footer">
        <span className="hint">◀ ▶ browse · Enter move list · Esc back</span>
        <button className="back-btn" onClick={onBack}>
          BACK
        </button>
      </div>
    </div>
  );
}
