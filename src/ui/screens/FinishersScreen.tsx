import { ENCORE_ARCADE_WINS } from '../../game-modes/arcade';
import { useState } from 'react';
import { app } from '../../engine/gameApp';
import { useMenuNav } from '../hooks';
import { ROSTER, SELECTABLE, getFighter } from '../../data/fighters';
import { Portrait } from '../Portrait';
import { OWNER_TOOLS } from '../../dev/ownerTools';
import {
  PLANNED_SLOTS, PLANNED_STAGE_FINALES, PRIMARY_FINAL_NOTES, STAGE_FINALES, commandText, primaryFinalNote, setFinisherOverrides,
  type FinisherOverride, type FinisherScript,
} from '../../finishers';
import { creatorUnlocked } from '../../data/fighters/creator';
import { DEFAULT_SETTINGS } from '../../settings/settings';

const TABS = ['COLLECTION', 'PRACTICE', ...(OWNER_TOOLS ? ['DEVELOPER'] : [])] as const;
const OVERRIDE_KEY = 'rr.finisherOverrides.v1';

/** Loads the owner's saved finisher overrides (owner builds only). */
export function loadFinisherOverrides(): void {
  if (!OWNER_TOOLS) return;
  try {
    const raw = localStorage.getItem(OVERRIDE_KEY);
    const o = raw ? (JSON.parse(raw) as { scripts?: Record<string, FinisherOverride>; stage?: boolean }) : {};
    setFinisherOverrides(o.scripts ?? {}, o.stage !== false);
  } catch {
    setFinisherOverrides({});
  }
}

/** Every finisher a roster slot owns: built primaries, planned Encore / Ultimate. */
function rows() {
  return ROSTER.map((r) => {
    const def = r.def ?? null;
    const primary = def ? primaryFinalNote(def) : PRIMARY_FINAL_NOTES.find((s) => s.owner === r.id);
    const hidden = r.creator && !creatorUnlocked(app.progress.unlocks);
    return { r, def, primary, hidden, playable: !!def?.playable && !hidden };
  });
}

function startPractice(fighterId: string, preview?: FinisherScript, arena = 'underground') {
  const p1 = getFighter(fighterId);
  const p2 = SELECTABLE.find((d) => d.id !== p1.id) ?? p1;
  app.startMatch({ mode: 'training', practice: true, p1, p2, costumes: [0, 0], difficulty: 0, roundsToWin: 1, roundSeconds: 0, arena, seed: 7 });
  if (preview) setTimeout(() => app.session?.previewFinale(preview), 1200);
}

export function FinishersScreen({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState(0);
  useMenuNav({ left: () => setTab((t) => (t + TABS.length - 1) % TABS.length), right: () => setTab((t) => (t + 1) % TABS.length), back: onBack });
  return (
    <div className="panel-screen finishers" data-testid="finishers-screen">
      <div className="panel-header">
        <span className="panel-title">FINAL JUDGMENT</span>
        <span className="tabs">
          {TABS.map((t, i) => (
            <button key={t} className={`tab ${i === tab ? 'on' : ''}`} onClick={() => setTab(i)} data-testid={`fn-tab-${t.toLowerCase()}`}>
              {t}
            </button>
          ))}
        </span>
      </div>
      <div className="panel-body">
        {TABS[tab] === 'COLLECTION' && <Collection />}
        {TABS[tab] === 'PRACTICE' && <Practice />}
        {TABS[tab] === 'DEVELOPER' && <Developer />}
      </div>
      <div className="panel-footer">
        <span className="hint">◀ ▶ switch tabs · Esc back</span>
        <button className="back-btn" onClick={onBack}>BACK</button>
      </div>
    </div>
  );
}

function Collection() {
  const all = rows();
  const done = app.progress.finishers;
  const built = all.filter((x) => x.primary && !x.hidden);
  const performed = built.filter((x) => (done[x.primary!.id] ?? 0) > 0).length;
  const totalSlots = all.length * 3;
  const pct = Math.round((performed / Math.max(1, totalSlots)) * 100);
  return (
    <div className="fn-collection" data-testid="finisher-collection">
      <div className="fn-summary">
        <b data-testid="fn-completion">{pct}%</b> complete · {performed} of {totalSlots} finishers performed ({all.length} fighters × Final Judgment, Encore, Ultimate). Encore and Ultimate Final Judgments are not built yet.
      </div>
      <div className="fn-grid">
        {all.map(({ r, primary, hidden, playable }) => (
          <div key={r.id} className={`fn-card ${playable ? '' : 'locked'}`}>
            <Portrait id={r.id} locked={hidden || !r.def} />
            <div className="fn-card-body">
              <div className="fn-fighter">{hidden ? '???' : r.name}</div>
              {primary && !hidden ? (
                <div className="fn-slot primary">
                  <span className="fn-slot-name">{primary.name}</span>
                  <span className="fn-slot-cmd">{commandText(primary.command)}</span>
                  <span className="fn-slot-state">
                    {!playable ? 'Fighter not playable yet' : (done[primary.id] ?? 0) > 0 ? `Performed ×${done[primary.id]}` : 'Available'}
                  </span>
                </div>
              ) : (
                <div className="fn-slot locked">Final Judgment hidden until this fighter is unlocked</div>
              )}
              {PLANNED_SLOTS(r.id).map((p) => (
                <div key={p.id} className="fn-slot locked">
                  <span className="fn-slot-name">{p.slot === 'encore' ? 'Encore' : 'Ultimate Final Judgment'}</span>
                  <span className="fn-slot-state">
                    Locked · not built yet · {p.requirement}
                    {p.slot === 'encore' && ` (${Math.min(ENCORE_ARCADE_WINS, app.progress.arcade[r.id]?.wins ?? 0)} / ${ENCORE_ARCADE_WINS})`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <h3>STAGE FINALES</h3>
      <div className="fn-stage">
        {STAGE_FINALES.map((s) => (
          <div key={s.id} className="fn-slot primary">
            <span className="fn-slot-name">{s.name} · The Recording Studio</span>
            <span className="fn-slot-cmd">{commandText(s.command)}</span>
            <span className="fn-slot-state">{(done[s.id] ?? 0) > 0 ? `Performed ×${done[s.id]}` : 'Available'}</span>
          </div>
        ))}
        {PLANNED_STAGE_FINALES.map((s) => (
          <div key={s.arena} className="fn-slot locked">
            <span className="fn-slot-name">{s.name} · {s.arena}</span>
            <span className="fn-slot-state">Planned · {s.needs}</span>
          </div>
        ))}
      </div>
      <h3>DUET</h3>
      <div className="fn-slot locked">
        <span className="fn-slot-name">Empire Unleashed (Duet)</span>
        <span className="fn-slot-state">Planned · needs tag-team gameplay, which this build does not have yet.</span>
      </div>
    </div>
  );
}

function Practice() {
  const list = rows().filter((x) => x.playable && x.primary);
  const [i, setI] = useState(0);
  const cur = list[Math.min(i, list.length - 1)];
  const s = cur.primary!;
  return (
    <div className="fn-practice" data-testid="finisher-practice">
      <div className="fn-pick">
        {list.map((x, k) => (
          <div key={x.r.id} className={`fn-pick-item ${k === i ? 'on' : ''}`} onClick={() => setI(k)} data-testid={`fn-pick-${x.r.id}`}>
            <Portrait id={x.r.id} />
            <span>{x.r.name}</span>
          </div>
        ))}
      </div>
      <div className="fn-detail">
        <div className="info-name">{s.name}</div>
        <div className="info-style">{cur.r.name} · FINAL JUDGMENT</div>
        <p className="bio">{s.desc}</p>
        <div className="fn-cmd-big" data-testid="fn-practice-command">{commandText(s.command)}</div>
        <p className="hint">→ means toward your opponent. Enter it after the match-deciding K.O. while DELIVER FINAL JUDGMENT! is on screen.</p>
        <div className="fn-actions">
          <button className="chip on" onClick={() => startPractice(cur.r.id)} data-testid="fn-practice-start">PRACTICE</button>
          <button className="chip" onClick={() => startPractice(cur.r.id, s)} data-testid="fn-preview">PREVIEW CINEMATIC</button>
          <button className="chip" onClick={() => startPractice(cur.r.id, undefined, 'studio')}>PRACTICE STAGE FINALE (RECORDING STUDIO)</button>
        </div>
        <p className="hint">Practice: the dummy goes down in one hit, the prompt never times out, your inputs are shown, and the round resets after every try.</p>
      </div>
    </div>
  );
}

/** Owner-only: timer, simplified commands, particles, Stage Finale switch, previews, timeline overrides, reset. */
function Developer() {
  const st = app.settings;
  const [, force] = useState(0);
  const [json, setJson] = useState(() => localStorage.getItem(OVERRIDE_KEY) ?? '{\n  "scripts": {},\n  "stage": true\n}');
  const [msg, setMsg] = useState('');
  const all = [...rows().filter((x) => x.primary).map((x) => ({ owner: x.r.id, s: x.primary! })), ...STAGE_FINALES.map((s) => ({ owner: 'gravity-x', s }))];
  const [pick, setPick] = useState(0);
  const save = () => {
    try {
      const o = JSON.parse(json);
      if (typeof o !== 'object' || o === null || Array.isArray(o)) throw new Error('top level must be an object');
      localStorage.setItem(OVERRIDE_KEY, JSON.stringify(o));
      loadFinisherOverrides();
      setMsg('Saved. Overrides apply from the next match.');
    } catch (e) {
      setMsg(`Not saved: ${(e as Error).message}`);
    }
  };
  const reset = () => {
    localStorage.removeItem(OVERRIDE_KEY);
    setJson('{\n  "scripts": {},\n  "stage": true\n}');
    loadFinisherOverrides();
    app.updateSettings({ finalNoteWindow: DEFAULT_SETTINGS.finalNoteWindow, simpleFinishers: DEFAULT_SETTINGS.simpleFinishers, finisherParticles: DEFAULT_SETTINGS.finisherParticles });
    setMsg('Reset to defaults.');
    force((n) => n + 1);
  };
  const p = all[pick];
  return (
    <div className="fn-dev form" data-testid="finisher-developer">
      <p className="hint">Owner build only. Changes are stored in this browser.</p>
      <div className="form-row">
        <span className="form-label">Activation window {st.finalNoteWindow}s</span>
        <span className="form-ctl"><input type="range" min={3} max={30} step={1} value={st.finalNoteWindow} onChange={(e) => app.updateSettings({ finalNoteWindow: +e.target.value })} /></span>
      </div>
      <div className="form-row">
        <span className="form-label">Particle intensity {Math.round(st.finisherParticles * 100)}%</span>
        <span className="form-ctl"><input type="range" min={0.2} max={1} step={0.1} value={st.finisherParticles} onChange={(e) => app.updateSettings({ finisherParticles: +e.target.value })} /></span>
      </div>
      <div className="form-row">
        <span className="form-label">Simplified commands</span>
        <span className="form-ctl"><button className={`chip ${st.simpleFinishers ? 'on' : ''}`} onClick={() => app.updateSettings({ simpleFinishers: !st.simpleFinishers })}>{st.simpleFinishers ? 'ON' : 'OFF'}</button></span>
      </div>
      <div className="form-row">
        <span className="form-label">Preview any finisher</span>
        <span className="form-ctl">
          <select value={pick} onChange={(e) => setPick(+e.target.value)} data-testid="fn-dev-pick">
            {all.map((x, k) => (
              <option key={x.s.id} value={k}>{x.s.name} ({x.s.owner})</option>
            ))}
          </select>
          <button className="chip" onClick={() => startPractice(SELECTABLE.some((d) => d.id === p.owner) ? p.owner : SELECTABLE[0].id, p.s, p.s.slot === 'stage' ? 'studio' : 'underground')}>PREVIEW</button>
        </span>
      </div>
      <div className="form-row">
        <span className="form-label">Timeline overrides (JSON)</span>
        <span className="form-ctl fn-json">
          <textarea value={json} onChange={(e) => setJson(e.target.value)} rows={10} spellCheck={false} />
          <span className="hint">{'{ "scripts": { "<finisher id>": { "command": ["D","F","SU"], "frames": 420, "victory": "...", "lines": [...], "camera": [...], "fx": [...] } }, "stage": true }'}. Ids: {all.slice(0, 4).map((x) => x.s.id).join(', ')}…</span>
        </span>
      </div>
      <div className="fn-actions">
        <button className="chip on" onClick={save}>SAVE OVERRIDES</button>
        <button className="chip" onClick={reset}>RESET TO DEFAULTS</button>
        <span className="hint">{msg}</span>
      </div>
    </div>
  );
}
