import { useMenuNav } from '../hooks';
import { Logo } from '../Logo';

export function Credits({ onBack }: { onBack: () => void }) {
  useMenuNav({ back: onBack, confirm: onBack });
  return (
    <div className="panel-screen credits" data-testid="credits">
      <div className="credits-body">
        <Logo size={0.55} tagline />
        <h3>A WORLD FAMOUS MEDIA GROUP PROTOTYPE</h3>
        <p>Game design, code, procedural characters, arena, music and sound: built for this project.</p>
        <p>
          Engine: Babylon.js (Apache-2.0) · UI: React (MIT) · Build: Vite (MIT) · Language: TypeScript (Apache-2.0)
        </p>
        <p>All fighters are original fictional characters. No real person&apos;s name, likeness or voice is used.</p>
        <p>Soundtrack and sound effects are synthesised in real time; no recorded or sampled music is included.</p>
        <p className="hint">See docs/ASSET_LICENSES.md for the full asset licensing registry.</p>
        <button className="back-btn" onClick={onBack}>
          BACK
        </button>
      </div>
    </div>
  );
}
