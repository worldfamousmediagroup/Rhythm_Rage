import { useState } from 'react';
import { app } from '../../engine/gameApp';
import { useMenuNav } from '../hooks';
import { MoveList } from './MoveList';
import { DIFFICULTIES } from '../../ai/cpu';
import type { DummyMode } from '../../game-modes/matchSession';
import { ControlsCard } from './Controls';

const DUMMY: DummyMode[] = ['stand', 'crouch', 'block', 'blockLow', 'jump', 'cpu'];

export function PauseMenu() {
  const s = app.session!;
  const training = s.opts.mode === 'training';
  const [view, setView] = useState<'main' | 'moves' | 'controls'>('main');
  const [i, setI] = useState(0);
  const [, force] = useState(0);
  const items: { label: string; act: () => void; value?: string; adjust?: (d: number) => void }[] = [
    { label: 'RESUME', act: () => app.resume() },
    { label: 'MOVE LIST', act: () => setView('moves') },
    { label: 'CONTROLS', act: () => setView('controls') },
  ];
  if (training) {
    items.push(
      {
        label: 'DUMMY', value: s.dummyMode.toUpperCase(), act: () => {},
        adjust: (d) => {
          s.dummyMode = DUMMY[(DUMMY.indexOf(s.dummyMode) + d + DUMMY.length) % DUMMY.length];
          force((x) => x + 1);
        },
      },
      {
        label: 'CPU LEVEL', value: s.cpu?.difficulty.name ?? '-', act: () => {},
        adjust: (d) => {
          const cur = DIFFICULTIES.findIndex((x) => x.id === s.cpu?.difficulty.id);
          s.setDifficulty(Math.max(0, Math.min(DIFFICULTIES.length - 1, cur + d)));
          force((x) => x + 1);
        },
      },
      {
        label: 'HITBOXES', value: app.renderer!.showHitboxes ? 'ON' : 'OFF', act: () => {},
        adjust: () => {
          app.renderer!.showHitboxes = !app.renderer!.showHitboxes;
          force((x) => x + 1);
        },
      },
      {
        label: 'UNLIMITED METER', value: s.sim.config.training?.infiniteMeter ? 'ON' : 'OFF', act: () => {},
        adjust: () => {
          if (s.sim.config.training) s.sim.config.training.infiniteMeter = !s.sim.config.training.infiniteMeter;
          force((x) => x + 1);
        },
      },
      { label: 'RESET POSITIONS', act: () => { s.sim.resetPositions(); app.resume(); } },
    );
  } else {
    items.push({ label: 'RESTART MATCH', act: () => app.rematch() });
  }
  items.push({ label: 'CHARACTER SELECT', act: () => app.go('select') }, { label: 'MAIN MENU', act: () => app.go('menu') });

  useMenuNav(
    {
      up: () => setI((x) => (x + items.length - 1) % items.length),
      down: () => setI((x) => (x + 1) % items.length),
      left: () => items[i].adjust?.(-1),
      right: () => items[i].adjust?.(1),
      confirm: () => (items[i].adjust ? items[i].adjust!(1) : items[i].act()),
      back: () => app.resume(),
    },
    view === 'main',
  );

  return (
    <div className="overlay pause" data-testid="pause-menu">
      {view === 'main' && (
        <div className="pause-box">
          <div className="pause-title">{s.pauseReason === 'disconnect' ? 'CONTROLLER DISCONNECTED' : 'PAUSED'}</div>
          {app.disconnectNotice && <div className="notice">{app.disconnectNotice}</div>}
          <ul className="menu-list">
            {items.map((it, k) => (
              <li key={it.label} className={`menu-item ${k === i ? 'active' : ''}`} onMouseEnter={() => setI(k)} onClick={() => (it.adjust ? it.adjust(1) : it.act())}>
                <span className="menu-label">{it.label}</span>
                {it.value && <span className="menu-value">◀ {it.value} ▶</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {view === 'moves' && <MoveList def={s.sim.fighters[0].def} onBack={() => setView('main')} />}
      {view === 'controls' && (
        <div className="pause-box wide">
          <ControlsCard />
          <button className="back-btn" onClick={() => setView('main')}>
            BACK
          </button>
        </div>
      )}
    </div>
  );
}
