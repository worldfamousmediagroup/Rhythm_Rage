import { useEffect, useRef } from 'react';
import type { DummyMode } from '../../game-modes/matchSession';
import { app } from '../../engine/gameApp';
import { audio } from '../../audio/audioEngine';
import { useFrame } from '../hooks';
import { Portrait } from '../Portrait';
import { GUARD_MAX, METER_MAX, RAGE_HEALTH_THRESHOLD, SUPER_COST } from '../../combat/constants';
import type { Fighter } from '../../combat/fighter';
import { Btn } from '../../combat/types';
import { keyLabel, PAD_LABELS, padFamily } from '../../input/bindings';
import { commandText, stepGlyph } from '../../finishers';
import { TouchControls, isTouchDevice, useTouchDevice } from '../TouchControls';

const CALLOUT_MS = 1400;

export function Hud() {
  useFrame();
  const s = app.session!;
  const sim = s.sim;
  const [a, b] = sim.fighters;
  const now = performance.now();
  const timer = sim.timerSeconds;
  const live = s.callouts.filter((c) => now - c.t < (c.kind === 'big' ? 1600 : c.kind === 'quote' ? 3200 : CALLOUT_MS));
  // Only the newest big callout shows: "FIGHT!" replaces "ROUND 2" instead of landing on top of it.
  const lastBig = live.filter((c) => c.kind === 'big').at(-1);
  const callouts = live.filter((c) => c.kind !== 'big' || c === lastBig);
  const training = s.opts.mode === 'training';
  const touch = useTouchDevice();
  const showTouch = touch && !s.paused && sim.phase !== 'matchOver';
  return (
    <div className={`hud ${s.finale.state === 'playing' ? 'cinematic' : ''} ${touch ? 'touch' : ''}`} data-testid="hud">
      {now - audio.trackStartedAt < 6000 && (audio.currentTrack || audio.trackError) && (
        <div className="now-playing" data-testid="now-playing">{audio.currentTrack ? `♪ ${audio.currentTrack}` : `♪ music failed to load (${audio.trackError})`}</div>
      )}
      <div className="hud-top">
        <PlayerBar f={a} side="left" label="P1" />
        <div className="hud-center">
          <div className="timer" data-testid="timer">
            {Number.isFinite(timer) ? String(timer).padStart(2, '0') : '∞'}
          </div>
          <div className="round-label">{training ? 'TRAINING' : `ROUND ${sim.round}`}</div>
        </div>
        <PlayerBar f={b} side="right" label={s.opts.mode === 'cpu' ? 'CPU' : s.opts.mode === 'training' ? 'DUMMY' : 'P2'} />
      </div>
      <div className="hud-bottom">
        <MeterBar f={a} side="left" canRage={sim.canRage(a)} player={0} human />
        <MeterBar f={b} side="right" canRage={sim.canRage(b)} player={1} human={s.opts.mode === 'versus'} />
      </div>
      <ComboCounter f={b} side="left" />
      <ComboCounter f={a} side="right" />
      <div className="callouts">
        {callouts.map((c) => (
          <div key={c.id} className={`callout ${c.kind}`} style={{ color: c.color }}>
            {c.text}
            {c.sub && <div className="callout-sub">{c.sub}</div>}
          </div>
        ))}
      </div>
      {sim.clash && <ClashMeter presses={sim.clash.presses} frames={sim.clash.frames} />}
      {s.finale.state === 'offer' && s.finale.human && <FinalePrompt />}
      {s.finale.state === 'playing' && s.finale.frame > 30 && <div className="finale-skip">Press any button to skip</div>}
      {s.finale.state === 'playing' && <FinaleText />}
      {training && <TrainingPanel />}
      {!touch && <div className="hud-hint">ESC / START: PAUSE</div>}
      {showTouch && (
        <TouchControls
          superReady={a.meter >= SUPER_COST}
          assist={a.def.companion && a.def.moveMap.assist ? { label: a.def.companion.name, ready: !(a.cooldowns[a.def.moveMap.assist] > 0) } : undefined}
          ultimate={a.def.moveMap.ultimate ? { label: a.def.moves[a.def.moveMap.ultimate]?.name ?? 'Ultimate', ready: sim.ultimateReady(a) } : undefined}
        />
      )}
    </div>
  );
}

function PlayerBar({ f, side, label }: { f: Fighter; side: 'left' | 'right'; label: string }) {
  const pct = Math.max(0, f.health / f.maxHealth);
  const red = useRef(pct);
  // "Recoverable" red damage trail drains slowly toward the real value.
  if (red.current < pct) red.current = pct;
  else red.current = Math.max(pct, red.current - 0.004);
  const need = app.session!.sim.config.roundsToWin;
  return (
    <div className={`player-bar ${side}`}>
      <div className="pb-portrait">
        <Portrait id={f.def.id} flip={side === 'right'} />
      </div>
      <div className="pb-main">
        <div className="pb-name">
          <span className="pb-tag">{label}</span> {f.def.name}
        </div>
        <div className={`health ${pct <= RAGE_HEALTH_THRESHOLD ? 'danger' : ''}`} data-testid={`health-${side}`}>
          <div className="health-trail" style={{ width: `${red.current * 100}%` }} />
          <div className="health-fill" style={{ width: `${pct * 100}%` }} />
        </div>
        <div className="guard">
          <div className="guard-fill" style={{ width: `${(f.guard / GUARD_MAX) * 100}%` }} />
        </div>
        <div className="wins">
          {Array.from({ length: need }, (_, i) => (
            <i key={i} className={i < f.wins ? 'on' : ''} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Companion assist status beside the meter: ready, or seconds left on its cooldown. */
function CompanionReady({ f }: { f: Fighter }) {
  const c = f.def.companion;
  const id = f.def.moveMap.assist;
  if (!c || !id) return null;
  const left = Math.ceil((f.cooldowns[id] ?? 0) / 60);
  return (
    <span className={`companion-cd ${left > 0 ? '' : 'on'}`} data-testid="companion-cd" title={`${c.name}: Down + Special + Throw`}>
      <img src={import.meta.env.BASE_URL + c.sprites.stand} alt="" />
      {left > 0 ? `${left}s` : c.name.toUpperCase()}
    </span>
  );
}

/** Ultimate status: an illuminated indicator once the meter is completely full (shown for both players, so the opponent can react). */
function UltimateReady({ f, human }: { f: Fighter; human: boolean }) {
  const id = f.def.moveMap.ultimate;
  const u = id ? f.def.moves[id] : undefined;
  const ready = !!u && app.session!.sim.ultimateReady(f);
  const was = useRef(ready);
  useEffect(() => {
    if (ready && !was.current) audio.play('chime');
    was.current = ready;
  }, [ready]);
  if (!u || !ready) return null;
  return (
    <div className="ultimate-ready" data-testid="ultimate-ready">
      <span className="ult-name">{u.name.toUpperCase()}</span>
      {human && <span className="ult-input"> · SUPER + SPECIAL</span>}
    </div>
  );
}

/**
 * SUPER METER: fills as you hit, block and take damage. Each half is one super; when it reaches the first notch
 * the bar glows gold, "SUPER READY" flashes with the button to press, and a chime plays.
 */
function MeterBar({ f, side, canRage, player, human }: { f: Fighter; side: 'left' | 'right'; canRage: boolean; player: number; human: boolean }) {
  const stocks = Math.floor(f.meter / SUPER_COST);
  const maxStocks = Math.floor(METER_MAX / SUPER_COST);
  const canSuper = f.meter >= SUPER_COST;
  const was = useRef(canSuper);
  useEffect(() => {
    if (canSuper && !was.current) audio.play('chime');
    was.current = canSuper;
  }, [canSuper]);
  const pct = Math.min(1, f.meter / METER_MAX) * 100;
  return (
    <div className={`meter ${side} ${canSuper ? 'super-ready' : ''}`} data-testid={`super-meter-${side}`}>
      <div className="meter-label">
        <span className="super-title">SUPER</span>
        <b className="super-stock">{stocks}/{maxStocks}</b>
        {canRage && <span className="ready rage">OVERTHROW READY</span>}
        {f.rage > 0 && (
          <span className="ready rage pulse">
            {f.def.rageMode?.name ? `OVERTHROW · ${f.def.rageMode.name.toUpperCase()}` : 'OVERTHROW MODE'}
          </span>
        )}
        {f.buff > 0 && <span className="ready buff">POWERED UP</span>}
        <CompanionReady f={f} />
      </div>
      <div className="super-bar">
        <div className="super-fill" style={{ width: `${pct}%` }} />
        {Array.from({ length: maxStocks - 1 }, (_, k) => (
          <div key={k} className="super-notch" style={{ [side === 'left' ? 'left' : 'right']: `${((k + 1) / maxStocks) * 100}%` }} />
        ))}
      </div>
      <UltimateReady f={f} human={human} />
      {canSuper && (
        <div className="super-prompt" data-testid={`super-ready-${side}`}>
          SUPER READY{human && <> · PRESS <b>{superLabel(player)}</b></>}
        </div>
      )}
    </div>
  );
}

function ComboCounter({ f, side }: { f: Fighter; side: 'left' | 'right' }) {
  if (f.comboHits < 2) return null;
  return (
    <div className={`combo ${side}`}>
      <div className="combo-n">{f.comboHits}</div>
      <div className="combo-t">HITS</div>
      <div className="combo-d">{f.comboDamage} DMG</div>
    </div>
  );
}

const BTN_NAMES: [number, string][] = [
  [Btn.LP, 'LP'], [Btn.HP, 'HP'], [Btn.LK, 'LK'], [Btn.HK, 'HK'], [Btn.Block, 'BLK'], [Btn.Throw, 'THR'], [Btn.Special, 'SP'], [Btn.Super, 'SUP'],
];

function dirArrow(bits: number, facing: number): string {
  const u = bits & Btn.Up, d = bits & Btn.Down;
  const fwd = bits & (facing === 1 ? Btn.Right : Btn.Left);
  const back = bits & (facing === 1 ? Btn.Left : Btn.Right);
  if (u && fwd) return '↗';
  if (u && back) return '↖';
  if (d && fwd) return '↘';
  if (d && back) return '↙';
  if (u) return '↑';
  if (d) return '↓';
  if (fwd) return '→';
  if (back) return '←';
  return '•';
}

const DUMMY_MODES: DummyMode[] = ['stand', 'crouch', 'block', 'blockLow', 'jump', 'cpu'];

function TrainingPanel() {
  const s = app.session!;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ses = app.session;
      if (!ses || ses.paused) return;
      if (e.code === 'F1') {
        e.preventDefault();
        app.renderer!.showHitboxes = !app.renderer!.showHitboxes;
      } else if (e.code === 'F2') {
        e.preventDefault();
        ses.dummyMode = DUMMY_MODES[(DUMMY_MODES.indexOf(ses.dummyMode) + 1) % DUMMY_MODES.length];
      } else if (e.code === 'F3') {
        e.preventDefault();
        ses.sim.fillMeter(0);
      } else if (e.code === 'Backspace') {
        e.preventDefault();
        ses.sim.resetPositions();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const a = s.sim.fighters[0];
  const m = a.move;
  const hist = a.buffer.history.slice(-14).reverse();
  return (
    <div className="training-panel" data-testid="training-panel">
      <div className="tp-title">INPUT HISTORY</div>
      <div className="tp-hist">
        {hist.map((h, i) => (
          <div key={i} className="tp-row">
            <span className="tp-dir">{dirArrow(h.bits, a.facing)}</span>
            {BTN_NAMES.filter(([b]) => h.bits & b).map(([, n]) => (
              <span key={n} className="tp-btn">
                {n}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="tp-title">FRAME DATA</div>
      <div className="tp-frame">
        {m ? (
          <>
            <div>{m.name}</div>
            <div>
              Startup {m.startup} · Active {m.active} · Recovery {m.recovery}
            </div>
            <div>
              Damage {m.damage} · {m.level.toUpperCase()}
            </div>
          </>
        ) : (
          <div>State: {a.state}</div>
        )}
      </div>
      <div className="tp-title">DUMMY: {s.dummyMode.toUpperCase()}</div>
      <div className="tp-keys">F1 hitboxes · F2 dummy mode · F3 fill meter · Backspace reset</div>
      <button type="button" className="tp-fill" data-testid="tp-fill-meter" onPointerDown={(e) => { e.preventDefault(); s.sim.fillMeter(0); }}>
        FILL METER
      </button>
    </div>
  );
}

/** Human-readable label of a player's Super control on their current device. */
function superLabel(player: number): string {
  if (player === 0 && isTouchDevice()) return 'SUPER';
  const dev = app.input.devices[player];
  if (dev.kind === 'keyboard') return keyLabel(app.input.keyBindings[dev.bindings].Super[0] ?? 'KeyP');
  const pad = navigator.getGamepads?.()[dev.index];
  const labels = PAD_LABELS[padFamily(pad?.id ?? '')];
  const combo = app.input.padBindings.Super[0] ?? [6];
  return combo.map((b) => labels[b] ?? `B${b}`).join(' + ');
}

/** NOW DO THEM DIRTY!: countdown, the winner's command (with progress) and the Stage Finale when the arena has one. */
function FinalePrompt() {
  const s = app.session!;
  const fin = s.finale;
  const left = fin.offerFrames ? Math.max(0, Math.ceil((fin.offerFrames - Math.max(fin.offerFrame, fin.offerClock)) / 60)) : null;
  const simple = s.simpleFinishers;
  const who = s.opts.mode === 'versus' ? `P${fin.winner + 1} · ` : '';
  return (
    <div className="finale-prompt" data-testid="final-note-prompt">
      <div className="fp-title">NOW DO THEM DIRTY!</div>
      {left !== null && <div className="fp-timer" data-testid="final-note-timer">{left}</div>}
      {fin.script && (
        <div className="fp-cmd" data-testid="final-note-command">
          <span className="fp-name">{who}{fin.script.name.toUpperCase()}</span>
          {simple ? (
            <span className="fp-keys">{superLabel(fin.winner)}</span>
          ) : (
            <span className="fp-keys">
              {fin.script.command.map((st, i) => (
                <b key={i} className={i < fin.progress ? 'done' : ''}>{stepGlyph(st)}</b>
              ))}
            </span>
          )}
        </div>
      )}
      {fin.stage && (
        <div className="fp-cmd stage" data-testid="stage-finale-command">
          <span className="fp-name">STAGE FINALE · {fin.stage.name.toUpperCase()}</span>
          <span className="fp-keys">{simple ? `↓ + ${superLabel(fin.winner)}` : commandText(fin.stage.command)}</span>
        </div>
      )}
      <div className="fp-sub">{s.opts.practice ? 'Practice: no time limit' : 'Block to finish normally'} · → is toward your opponent</div>
      {s.opts.practice && <InputHistory />}
    </div>
  );
}

function InputHistory() {
  const fin = app.session!.finale;
  return (
    <div className="fp-history" data-testid="final-note-history">
      {fin.history.slice(-12).map((h, i) => (
        <b key={i} className={h.ok ? 'ok' : 'miss'}>{stepGlyph(h.step as never)}</b>
      ))}
    </div>
  );
}

/** Subtitles during the cinematic, then FINAL JUDGMENT with the winner's name and the finisher's title. */
function FinaleText() {
  const s = app.session!;
  const fin = s.finale;
  const def = s.sim.fighters[fin.winner]?.def;
  const script = fin.script;
  if (!script || !def) return null;
  const subs = app.settings.subtitles;
  const lines = (script.lines ?? []).filter((l) => fin.frame >= l.at && fin.frame < l.until && (subs || l.style === 'shout'));
  return (
    <div className="finale-text" data-testid="final-note-text">
      {lines.map((l, i) =>
        l.style === 'shout' ? (
          <div key={i} className="finale-shout">{l.text}</div>
        ) : (
          <div key={i} className="finale-line">
            “{l.text}”{l.speaker && <span className="finale-speaker">{l.speaker}</span>}
          </div>
        ),
      )}
      {fin.frame >= fin.length - 70 && (
        <div className="finale-win" data-testid="final-note-banner">
          <div className="fw-0">DONE DIRTY</div>
          <div className="fw-1">{def.name}</div>
          <div className="fw-2">{script.slot === 'stage' ? `STAGE FINALE · ${script.name.toUpperCase()}` : script.name.toUpperCase()}</div>
        </div>
      )}
    </div>
  );
}

/** POWER CLASH: both sides mash an attack button; the bar shows who is winning and the time left. */
function ClashMeter({ presses, frames }: { presses: [number, number]; frames: number }) {
  const [p, q] = presses;
  const share = p + q === 0 ? 0.5 : p / (p + q);
  return (
    <div className="clash-meter" data-testid="clash-meter">
      <div className="clash-title">POWER CLASH · MASH ATTACK</div>
      <div className="clash-bar">
        <div className="clash-fill" style={{ width: `${Math.round(share * 100)}%` }} />
      </div>
      <div className="clash-counts">
        <b data-testid="clash-p1">{p}</b>
        <span>{Math.ceil(frames / 60)}</span>
        <b data-testid="clash-p2">{q}</b>
      </div>
    </div>
  );
}
