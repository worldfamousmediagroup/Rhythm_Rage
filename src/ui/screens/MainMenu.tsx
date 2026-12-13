import { useState } from 'react';
import { app } from '../../engine/gameApp';
import { useMenuNav } from '../hooks';
import { Logo } from '../Logo';
import type { SelectMode } from './CharacterSelect';
import { audio } from '../../audio/audioEngine';
import { OWNER_TOOLS } from '../../dev/ownerTools';
import { CREATOR_PACK } from '../../data/fighters/creator';

interface Item {
  label: string;
  desc: string;
  ready: boolean;
  action?: () => void;
}

export function MainMenu({ onSelect }: { onSelect: (m: SelectMode) => void }) {
  const items: Item[] = [
    { label: 'PLAY NOW', desc: 'Pick a fighter and an opponent and step straight onto the stage against the CPU.', ready: true, action: () => onSelect('cpu') },
    { label: 'ARCADE MODE', desc: 'Pick a fighter and climb a ladder of six rivals that get tougher every fight, then face THE EXECUTIVE.', ready: true, action: () => onSelect('arcade') },
    { label: 'VERSUS MODE', desc: 'Local two-player battles. Two controllers, or share one keyboard (P1: WASD + JKLI, P2: Arrows + Numpad).', ready: true, action: () => onSelect('versus') },
    { label: 'STORY MODE', desc: 'The fight for the Platinum Crown. Original story, planned for a future phase.', ready: false },
    { label: 'TRAINING MODE', desc: 'Unlimited health and time, hitbox view, frame data, input history and dummy settings.', ready: true, action: () => onSelect('training') },
    { label: 'ONLINE MULTIPLAYER', desc: 'Ranked and casual online play with rollback netcode. Not built yet.', ready: false },
    { label: 'CREATE A FIGHTER', desc: 'Design your own legend. Planned expansion.', ready: false },
    { label: 'THE FINAL NOTE', desc: 'Finisher collection, every command, cinematic previews and Final Note practice.', ready: true, action: () => app.go('finishers') },
    { label: 'FIGHTERS', desc: 'Biographies, statistics and full move lists for every playable fighter.', ready: true, action: () => app.go('fighters') },
    { label: 'THE VAULT', desc: 'Unlockable costumes, concept art and music tracks bought with Platinum Points. Coming soon.', ready: false },
    { label: 'LEADERBOARDS', desc: 'Global rankings. Requires online services, not built yet.', ready: false },
    { label: 'SETTINGS', desc: 'Graphics, audio, gameplay, controls and controller test.', ready: true, action: () => app.go('settings') },
    { label: 'CREDITS', desc: 'Who made this, and the asset licensing summary.', ready: true, action: () => app.go('credits') },
    ...(OWNER_TOOLS && CREATOR_PACK ? [{ label: 'OWNER PANEL', desc: `Unlock, tune and configure ${CREATOR_PACK.legendary.name}. Owner build only.`, ready: true, action: () => app.go('owner') }] : []),
    ...(import.meta.env.DEV ? [{ label: 'DEV: BALANCING', desc: 'Developer-only fighter balancing (development builds only).', ready: true, action: () => app.go('balance') }] : []),
  ];
  const [i, setI] = useState(0);
  const activate = (k: number) => {
    const it = items[k];
    if (!it.ready) {
      audio.play('menuBack');
      return;
    }
    it.action?.();
  };
  useMenuNav({
    up: () => setI((x) => (x + items.length - 1) % items.length),
    down: () => setI((x) => (x + 1) % items.length),
    confirm: () => activate(i),
    back: () => app.go('title'),
  });
  const p = app.progress;
  return (
    <div className="main-menu" data-testid="main-menu">
      <div className="menu-left">
        <Logo size={0.5} />
        <ul className="menu-list">
          {items.map((it, k) => (
            <li
              key={it.label}
              className={`menu-item ${k === i ? 'active' : ''} ${it.ready ? '' : 'soon'}`}
              onMouseEnter={() => setI(k)}
              onClick={() => {
                audio.play(it.ready ? 'menuConfirm' : 'menuBack');
                activate(k);
              }}
              data-testid={`menu-${it.label.toLowerCase().replace(/\s+/g, '-')}`}
            >
              <span className="menu-label">{it.label}</span>
              {!it.ready && <span className="soon-tag">COMING SOON</span>}
            </li>
          ))}
        </ul>
      </div>
      <div className="menu-desc">
        <div className="desc-title">{items[i].label}</div>
        <div className="desc-body">{items[i].desc}</div>
        <div className="profile">
          <div>
            <b>{p.platinumPoints}</b> PLATINUM POINTS
          </div>
          <div>
            {p.wins}W · {p.losses}L · {p.draws}D · BEST COMBO {p.highestCombo}
          </div>
        </div>
        <div className="hint">↑↓ / D-pad to move · Enter / J / Cross to select · Esc to go back</div>
      </div>
    </div>
  );
}
