import { useRef, useState } from 'react';
import { app } from '../../engine/gameApp';
import { useApp, useFrame, useMenuNav } from '../hooks';
import { ControlsCard } from './Controls';
import { DIFFICULTIES } from '../../ai/cpu';
import type { GraphicsQuality } from '../../settings/settings';
import { padFamily, PAD_LABELS } from '../../input/bindings';
import { Btn } from '../../combat/types';
import { exportSave, importSave, saveProgress, EMPTY_PROGRESS, favoriteFighter } from '../../progression/progression';

const TABS = ['GRAPHICS', 'AUDIO', 'GAMEPLAY', 'CONTROLS', 'CONTROLLER TEST', 'SAVE DATA'] as const;

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const a = useApp();
  const [tab, setTab] = useState(0);
  const [capturing, setCapturing] = useState(false);
  useMenuNav(
    {
      left: () => setTab((t) => (t + TABS.length - 1) % TABS.length),
      right: () => setTab((t) => (t + 1) % TABS.length),
      back: onBack,
    },
    !capturing,
  );
  const s = a.settings;
  const set = app.updateSettings.bind(app);
  return (
    <div className="panel-screen settings" data-testid="settings">
      <div className="panel-header">
        <span className="panel-title">SETTINGS</span>
        <div className="tabs">
          {TABS.map((t, i) => (
            <button key={t} className={`tab ${i === tab ? 'on' : ''}`} onClick={() => setTab(i)}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="panel-body">
        {TABS[tab] === 'GRAPHICS' && (
          <div className="form">
            <Row label="Quality preset">
              {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((q) => (
                <button key={q} className={`chip ${s.graphics === q ? 'on' : ''}`} onClick={() => set({ graphics: q })} data-testid={`gfx-${q}`}>
                  {q.toUpperCase()}
                </button>
              ))}
            </Row>
            <Row label={`Render scale ${(s.renderScale * 100).toFixed(0)}%`}>
              <input type="range" min={0.5} max={1} step={0.05} value={s.renderScale} onChange={(e) => set({ renderScale: +e.target.value })} />
            </Row>
            <Toggle label="Realistic fighter models (off = lightweight stylised models)" v={s.realisticModels} on={(v) => set({ realisticModels: v })} />
            <Toggle label="Bloom / neon glow" v={s.bloom} on={(v) => set({ bloom: v })} />
            <Toggle label="Particle effects" v={s.particles} on={(v) => set({ particles: v })} />
            <Toggle label="Camera shake" v={s.cameraShake} on={(v) => set({ cameraShake: v })} />
            <Toggle label="Cinematic camera (supers, KO)" v={s.cinematicCamera} on={(v) => set({ cinematicCamera: v })} />
            <Toggle label="Reduced motion (no shake, no slow-motion, no zooms)" v={s.reducedMotion} on={(v) => set({ reducedMotion: v })} />
            <Toggle label="Reduced flashing (no strobes or white flashes)" v={s.reducedFlashing} on={(v) => set({ reducedFlashing: v })} />
            <Row label={`Final Judgment particles ${Math.round(s.finisherParticles * 100)}%`}>
              <input type="range" min={0.2} max={1} step={0.1} value={s.finisherParticles} onChange={(e) => set({ finisherParticles: +e.target.value })} />
            </Row>
            <Toggle label="Cinematic subtitles" v={s.subtitles} on={(v) => set({ subtitles: v })} />
            <Toggle label="Show FPS / frame time" v={s.showFps} on={(v) => set({ showFps: v })} />
            <Toggle label="Prefer WebGPU (applies on reload)" v={s.preferWebGPU} on={(v) => set({ preferWebGPU: v })} />
            <div className="hint">Current renderer: {app.renderer?.backend}. Combat always runs at a fixed 60 Hz regardless of display refresh rate.</div>
          </div>
        )}
        {TABS[tab] === 'AUDIO' && (
          <div className="form">
            {(['master', 'music', 'sfx', 'announcer', 'crowd'] as const).map((k) => (
              <Row key={k} label={`${k.toUpperCase()} ${(s.volume[k] * 100).toFixed(0)}%`}>
                <input type="range" min={0} max={1} step={0.05} value={s.volume[k]} onChange={(e) => set({ volume: { ...s.volume, [k]: +e.target.value } })} />
              </Row>
            ))}
            <Toggle label="Announcer voice (uses your system's speech voice)" v={s.announcerVoice} on={(v) => set({ announcerVoice: v })} />
            <div className="hint">Sound effects are generated live in your browser. Music plays on the menus only. No voice clones are used.</div>
          </div>
        )}
        {TABS[tab] === 'GAMEPLAY' && (
          <div className="form">
            <Row label="Default CPU difficulty">
              {DIFFICULTIES.map((d, i) => (
                <button key={d.id} className={`chip ${s.difficulty === i ? 'on' : ''}`} onClick={() => set({ difficulty: i })}>
                  {d.name.toUpperCase()}
                </button>
              ))}
            </Row>
            <Row label="Rounds to win">
              {[1, 2, 3].map((n) => (
                <button key={n} className={`chip ${s.roundsToWin === n ? 'on' : ''}`} onClick={() => set({ roundsToWin: n })}>
                  {n === 1 ? '1 (single round)' : n === 2 ? '2 (best of 3)' : '3 (best of 5)'}
                </button>
              ))}
            </Row>
            <Row label="Round time">
              {[30, 60, 99, 0].map((n) => (
                <button key={n} className={`chip ${s.roundSeconds === n ? 'on' : ''}`} onClick={() => set({ roundSeconds: n })}>
                  {n === 0 ? 'UNLIMITED' : `${n}s`}
                </button>
              ))}
            </Row>
            <Row label="Final Judgment window">
              {[5, 10, 15, 20].map((n) => (
                <button key={n} className={`chip ${s.finalNoteWindow === n ? 'on' : ''}`} onClick={() => set({ finalNoteWindow: n })}>
                  {n}s
                </button>
              ))}
            </Row>
            <Toggle label="Simplified Final Judgment commands (just press Super)" v={s.simpleFinishers} on={(v) => set({ simpleFinishers: v })} />
            <Toggle label="Always finish: Final Judgment plays on its own if no command is entered" v={s.autoFinishers} on={(v) => set({ autoFinishers: v })} />
          </div>
        )}
        {TABS[tab] === 'CONTROLS' && (
          <div className="form">
            <ControlsCard onCapture={setCapturing} />
            <Toggle label="Controller vibration (where the browser supports it)" v={s.vibration} on={(v) => set({ vibration: v })} />
            <Row label={`Stick deadzone ${(s.deadzone * 100).toFixed(0)}%`}>
              <input type="range" min={0.1} max={0.7} step={0.05} value={s.deadzone} onChange={(e) => set({ deadzone: +e.target.value })} />
            </Row>
          </div>
        )}
        {TABS[tab] === 'CONTROLLER TEST' && <PadTest />}
        {TABS[tab] === 'SAVE DATA' && <SaveData />}
      </div>
      <div className="panel-footer">
        <span className="hint">◀ ▶ switch tabs · Esc back</span>
        <button className="back-btn" onClick={onBack} data-testid="settings-back">
          BACK
        </button>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="form-row">
      <span className="form-label">{label}</span>
      <span className="form-ctl">{children}</span>
    </div>
  );
}

function Toggle({ label, v, on }: { label: string; v: boolean; on: (v: boolean) => void }) {
  return (
    <Row label={label}>
      <button className={`toggle ${v ? 'on' : ''}`} onClick={() => on(!v)}>
        {v ? 'ON' : 'OFF'}
      </button>
    </Row>
  );
}

function PadTest() {
  useFrame();
  const pads = app.input.pads();
  const kb = app.input.read(0);
  const names: [number, string][] = [
    [Btn.Up, '↑'], [Btn.Down, '↓'], [Btn.Left, '←'], [Btn.Right, '→'], [Btn.LP, 'LP'], [Btn.HP, 'HP'], [Btn.LK, 'LK'], [Btn.HK, 'HK'],
    [Btn.Block, 'BLOCK'], [Btn.Throw, 'THROW'], [Btn.Special, 'SPECIAL'], [Btn.Super, 'SUPER'],
  ];
  return (
    <div className="form padtest" data-testid="pad-test">
      <div className="hint">Connect a controller and press any button. Hot-plugging is supported. Vibration is tested with the button below.</div>
      <div className="pt-row">
        <b>PLAYER 1 (current device) ACTIONS:</b>
        {names.map(([b, n]) => (
          <span key={n} className={`pt-btn ${kb & b ? 'on' : ''}`}>
            {n}
          </span>
        ))}
      </div>
      {pads.length === 0 && <div className="notice">No controllers detected. (Browsers only report a controller after you press one of its buttons.)</div>}
      {pads.map((p) => {
        const fam = padFamily(p.id);
        return (
          <div key={p.index} className="pt-pad">
            <div>
              <b>#{p.index}</b> {p.id} · {fam === 'playstation' ? 'PlayStation layout' : 'Xbox / standard layout'}
            </div>
            <div className="pt-buttons">
              {p.buttons.map((on, i) => (
                <span key={i} className={`pt-btn ${on ? 'on' : ''}`}>
                  {PAD_LABELS[fam][i] ?? i}
                </span>
              ))}
            </div>
            <div className="pt-axes">Axes: {p.axes.map((x) => x.toFixed(2)).join('  ')}</div>
            <button
              className="chip"
              onClick={() => {
                app.input.devices[0] = { kind: 'gamepad', index: p.index };
                app.input.vibrate(0, 1, 300);
              }}
            >
              TEST VIBRATION
            </button>
          </div>
        );
      })}
    </div>
  );
}

function SaveData() {
  const a = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const p = a.progress;
  const pct = p.matches ? Math.round((p.wins / p.matches) * 100) : 0;
  return (
    <div className="form">
      <div className="save-stats">
        <div>Matches <b>{p.matches}</b></div>
        <div>Wins / Losses / Draws <b>{p.wins} / {p.losses} / {p.draws}</b></div>
        <div>Win rate <b>{pct}%</b></div>
        <div>Highest combo <b>{p.highestCombo}</b></div>
        <div>Round KOs <b>{p.knockouts}</b></div>
        <div>Perfect victories <b>{p.perfects}</b></div>
        <div>Specials / Supers <b>{p.specials} / {p.supers}</b></div>
        <div>Favorite fighter <b>{favoriteFighter(p)?.toUpperCase() ?? '—'}</b></div>
        <div>Crown Points <b>{p.platinumPoints}</b></div>
      </div>
      <Row label="Export / import">
        <button
          className="chip"
          onClick={() => {
            const blob = new Blob([exportSave(p)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const el = document.createElement('a');
            el.href = url;
            el.download = 'overthrown-save.json';
            el.click();
            URL.revokeObjectURL(url);
          }}
        >
          EXPORT SAVE
        </button>
        <button className="chip" onClick={() => fileRef.current?.click()}>
          IMPORT SAVE
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          style={{ display: 'none' }}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              const np = importSave(await f.text());
              app.progress = np;
              saveProgress(np);
              setMsg('Save imported.');
              app.emit();
            } catch (err) {
              setMsg(String((err as Error).message));
            }
          }}
        />
        <button
          className="chip danger"
          onClick={() => {
            if (!window.confirm('Reset all local progress?')) return;
            app.progress = structuredClone(EMPTY_PROGRESS);
            saveProgress(app.progress);
            app.emit();
          }}
        >
          RESET PROGRESS
        </button>
      </Row>
      {msg && <div className="notice">{msg}</div>}
      <div className="hint">Progress is stored only in this browser (localStorage). No accounts, no servers, no purchases.</div>
    </div>
  );
}
