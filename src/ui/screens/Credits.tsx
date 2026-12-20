import { useMenuNav } from '../hooks';
import { Logo } from '../Logo';

export function Credits({ onBack }: { onBack: () => void }) {
  useMenuNav({ back: onBack, confirm: onBack });
  return (
    <div className="panel-screen credits" data-testid="credits">
      <div className="credits-body">
        <Logo size={0.55} tagline />
        <h3>A WORLD FAMOUS MEDIA GROUP PROTOTYPE</h3>
        <p>Game design, code, characters, arenas, music and sound: built for this project.</p>
        <p>
          Fighter bodies built from the MakeHuman base mesh, targets, eyes and rig (MakeHuman / MPFB2 contributors, CC0). Animations from Mesh2Motion (Scott Petrovic and contributors, CC0), retargeted for this game.
        </p>
        <p>
          Engine: Babylon.js (Apache-2.0) · UI: React (MIT) · Build: Vite (MIT) · Language: TypeScript (Apache-2.0)
        </p>
        <p>All fighters are original fictional characters. No real person&apos;s name, likeness or voice is used.</p>
        <p>Sound effects are synthesised in real time. Fights have no background music; the menus play the main theme where the owner has supplied it.</p>
        <p className="hint">See docs/ASSET_LICENSES.md for the full asset licensing registry.</p>
        <button className="back-btn" onClick={onBack}>
          BACK
        </button>
      </div>
    </div>
  );
}
