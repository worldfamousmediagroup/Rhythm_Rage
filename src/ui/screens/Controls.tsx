import { useEffect, useState } from 'react';
import { ACTIONS, PAD_ACTIONS, PAD_LABELS, keyLabel, padButtonLabel, padFamily, remapKey, remapPad, type Action, type PadAction } from '../../input/bindings';
import { app } from '../../engine/gameApp';
import { useApp } from '../hooks';

type Target = { kind: 'key'; player: 0 | 1; action: Action } | { kind: 'pad'; action: PadAction };

const ACTION_LABEL = Object.fromEntries(ACTIONS.map((a) => [a.action, a.label])) as Record<Action, string>;

/**
 * Bindings table with click-to-remap. While a slot is listening, the next key
 * (or controller button) is bound to it; Escape cancels. A key that is already
 * used elsewhere swaps places, so no two actions share an input.
 */
export function ControlsCard({ onCapture }: { onCapture?: (capturing: boolean) => void }) {
  useApp();
  const [target, setTarget] = useState<Target | null>(null);
  const [msg, setMsg] = useState('');
  const [k1, k2] = app.input.keyBindings;
  const pad = app.input.padBindings;
  const pads = app.input.pads();
  const fam = pads[0] ? padFamily(pads[0].id) : 'xbox';

  useEffect(() => onCapture?.(target !== null), [target, onCapture]);

  // Keyboard capture: runs before the game's own listener and swallows the key.
  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === 'Escape') {
        setTarget(null);
        setMsg('Cancelled.');
        return;
      }
      if (target.kind !== 'key') return;
      const r = remapKey(app.input.keyBindings, target.player, target.action, e.code);
      if (!r) {
        setMsg(`${keyLabel(e.code)} is reserved for menus and can't be bound.`);
        return;
      }
      app.input.keyBindings = r.bindings;
      app.saveBindings();
      setMsg(
        `P${target.player + 1} ${ACTION_LABEL[target.action]} → ${keyLabel(e.code)}` +
          (r.swapped ? `. ${r.swapped.player !== undefined ? `P${r.swapped.player + 1} ` : ''}${ACTION_LABEL[r.swapped.action]} took its old key.` : '.'),
      );
      setTarget(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [target]);

  // Controller capture: wait for every button to be released, then take the next press.
  useEffect(() => {
    if (!target || target.kind !== 'pad') return;
    let raf = 0;
    let armed = false;
    const loop = () => {
      const down: number[] = [];
      for (const p of app.input.pads()) p.buttons.forEach((b, i) => b && down.push(i));
      if (!armed) armed = down.length === 0;
      else if (down.length) {
        const btn = down[0];
        if (btn === 9) {
          setTarget(null);
          setMsg('Cancelled.');
          return;
        }
        const r = remapPad(app.input.padBindings, target.action, btn);
        if (!r) setMsg(`${padButtonLabel(btn, fam)} is reserved (pause / D-pad) and can't be bound.`);
        else {
          app.input.padBindings = r.bindings;
          app.saveBindings();
          setMsg(`Controller ${ACTION_LABEL[target.action]} → ${padButtonLabel(btn, fam)}` + (r.swapped ? `. ${ACTION_LABEL[r.swapped.action]} took its old button.` : '.'));
          setTarget(null);
          return;
        }
        armed = false;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [target, fam]);

  const same = (t: Target) => target !== null && JSON.stringify(t) === JSON.stringify(target);
  const keyCell = (player: 0 | 1, action: Action, codes: string[]) => {
    const t: Target = { kind: 'key', player, action };
    return (
      <button className={`bind ${same(t) ? 'listening' : ''}`} onClick={() => setTarget(same(t) ? null : t)} data-testid={`bind-p${player + 1}-${action}`}>
        {same(t) ? 'PRESS A KEY…' : codes.map(keyLabel).join(' / ') || '—'}
      </button>
    );
  };
  const padText = (action: PadAction, f: 'playstation' | 'xbox') =>
    action === 'Super' ? pad.Super.map((c) => c.map((i) => padButtonLabel(i, f)).join(' + ')).join(' or ') : pad[action].map((i) => padButtonLabel(i, f)).join(' / ');

  return (
    <div className="controls-card" data-testid="controls">
      <div className="hint">Click a binding, then press the new key or controller button. Esc (or Options/Menu) cancels. Menus always also accept arrows, Enter and Esc.</div>
      <table>
        <thead>
          <tr>
            <th>ACTION</th>
            <th>P1 KEYBOARD</th>
            <th>P2 KEYBOARD</th>
            <th>CONTROLLER ({fam === 'playstation' ? 'PLAYSTATION' : 'XBOX'} LABELS)</th>
          </tr>
        </thead>
        <tbody>
          {ACTIONS.map(({ action, label }) => {
            const pa = (PAD_ACTIONS as readonly string[]).includes(action) ? (action as PadAction) : null;
            const t: Target | null = pa ? { kind: 'pad', action: pa } : null;
            return (
              <tr key={action}>
                <td>{label}</td>
                <td>{keyCell(0, action, k1[action])}</td>
                <td>{keyCell(1, action, k2[action])}</td>
                <td>
                  {t ? (
                    <button className={`bind ${same(t) ? 'listening' : ''}`} onClick={() => setTarget(same(t) ? null : t)} data-testid={`bind-pad-${action}`}>
                      {same(t) ? 'PRESS A BUTTON…' : padText(pa!, fam) || '—'}
                    </button>
                  ) : (
                    <span className="bind fixed">D-pad / Left stick</span>
                  )}
                </td>
              </tr>
            );
          })}
          <tr>
            <td>Pause</td>
            <td><span className="bind fixed">Esc</span></td>
            <td><span className="bind fixed">Esc</span></td>
            <td><span className="bind fixed">{PAD_LABELS[fam][9]}</span></td>
          </tr>
        </tbody>
      </table>
      <div className="remap-footer">
        <span className="remap-msg" data-testid="remap-msg" aria-live="polite">{msg}</span>
        <button
          className="chip"
          data-testid="bind-reset"
          onClick={() => {
            setTarget(null);
            app.saveBindings(true);
            setMsg('All bindings reset to defaults.');
          }}
        >
          RESET TO DEFAULTS
        </button>
      </div>
      <div className="hint">
        Keyboard ghosting: many keyboards cannot register more than 3–4 keys at once. If inputs drop while two people share one keyboard, use a controller for one player.
      </div>
    </div>
  );
}
