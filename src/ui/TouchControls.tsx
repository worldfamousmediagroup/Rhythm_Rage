import { useEffect, useRef, useState } from 'react';
import { app } from '../engine/gameApp';
import { Btn } from '../combat/types';

/** True on phones and tablets (a coarse pointer or touch support). Can be forced with ?touch=1 for testing. */
export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (/[?&]touch=1\b/.test(window.location.search)) return true;
  return window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}

export function useTouchDevice(): boolean {
  const [touch, setTouch] = useState(isTouchDevice);
  useEffect(() => {
    // A touch on a laptop with a touchscreen turns the controls on.
    const on = (e: PointerEvent) => e.pointerType === 'touch' && setTouch(true);
    window.addEventListener('pointerdown', on);
    return () => window.removeEventListener('pointerdown', on);
  }, []);
  return touch;
}

type Btns = { id: string; label: string; bit: number; cls?: string }[];
const BUTTONS: Btns = [
  { id: 'lp', label: 'LP', bit: Btn.LP },
  { id: 'hp', label: 'HP', bit: Btn.HP },
  { id: 'sp', label: 'SP', bit: Btn.Special, cls: 'sp' },
  { id: 'lk', label: 'LK', bit: Btn.LK },
  { id: 'hk', label: 'HK', bit: Btn.HK },
  { id: 'sup', label: 'SUPER', bit: Btn.Super, cls: 'sup' },
  { id: 'blk', label: 'BLOCK', bit: Btn.Block, cls: 'blk' },
  { id: 'thr', label: 'THROW', bit: Btn.Throw, cls: 'thr' },
];

const STICK_R = 56; // px, travel radius of the stick
const DEAD = 0.32; // of the radius

/**
 * On-screen controls for phones and tablets (player 1): an 8-way stick on the left (it appears where
 * the thumb lands), the attack buttons on the right, and a pause button. Multi-touch: hold block with
 * one finger while pressing a direction with the other, or SP + a punch for a special.
 */
/** Down + Special + Throw in one press: a companion assist. */
const ASSIST_BITS = Btn.Down | Btn.Special | Btn.Throw;
/** Super + Special in one press: the fighter's ultimate (needs a full meter). */
const ULTIMATE_BITS = Btn.Super | Btn.Special;

export function TouchControls({ superReady, assist, ultimate }: { superReady: boolean; assist?: { label: string; ready: boolean }; ultimate?: { label: string; ready: boolean } }) {
  const stickBits = useRef(0);
  const btnBits = useRef(0);
  const stickPtr = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const btnPtrs = useRef(new Map<number, number>());
  const [knob, setKnob] = useState<{ ox: number; oy: number; dx: number; dy: number } | null>(null);
  const [held, setHeld] = useState(0);

  const push = () => {
    app.input.setTouch(stickBits.current | btnBits.current);
    setHeld(btnBits.current);
  };

  useEffect(() => () => app.input.setTouch(0), []);

  const dirFrom = (dx: number, dy: number) => {
    const len = Math.hypot(dx, dy);
    if (len < STICK_R * DEAD) return 0;
    const a = Math.atan2(dy, dx); // screen: +y is down
    let bits = 0;
    const sector = Math.round(a / (Math.PI / 4)); // -4..4
    // 8 sectors: 0 right, 2 down, -2 up, ±4 left
    if ([-1, 0, 1].includes(sector)) bits |= Btn.Right;
    if ([3, 4, -4, -3].includes(sector)) bits |= Btn.Left;
    if ([1, 2, 3].includes(sector)) bits |= Btn.Down;
    if ([-1, -2, -3].includes(sector)) bits |= Btn.Up;
    return bits;
  };

  const stickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPtr.current !== null) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    stickPtr.current = e.pointerId;
    const r = e.currentTarget.getBoundingClientRect();
    origin.current = { x: e.clientX, y: e.clientY };
    setKnob({ ox: e.clientX - r.left, oy: e.clientY - r.top, dx: 0, dy: 0 });
  };
  const stickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPtr.current) return;
    let dx = e.clientX - origin.current.x;
    let dy = e.clientY - origin.current.y;
    const len = Math.hypot(dx, dy);
    if (len > STICK_R) {
      dx = (dx / len) * STICK_R;
      dy = (dy / len) * STICK_R;
    }
    const bits = dirFrom(dx, dy);
    if (bits !== stickBits.current) {
      stickBits.current = bits;
      push();
    }
    setKnob((k) => (k ? { ...k, dx, dy } : k));
  };
  const stickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPtr.current) return;
    stickPtr.current = null;
    stickBits.current = 0;
    setKnob(null);
    push();
  };

  const btnDown = (bit: number) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    btnPtrs.current.set(e.pointerId, bit);
    btnBits.current |= bit;
    push();
    navigator.vibrate?.(8);
  };
  const btnUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const bit = btnPtrs.current.get(e.pointerId);
    if (bit === undefined) return;
    btnPtrs.current.delete(e.pointerId);
    let still = 0;
    for (const b of btnPtrs.current.values()) still |= b;
    btnBits.current = still;
    push();
  };

  return (
    <div className="touch-controls" data-testid="touch-controls">
      <div
        className="touch-stick-zone"
        data-testid="touch-stick"
        onPointerDown={stickDown}
        onPointerMove={stickMove}
        onPointerUp={stickUp}
        onPointerCancel={stickUp}
      >
        {knob ? (
          <div className="touch-stick" style={{ left: knob.ox, top: knob.oy }}>
            <div className="touch-knob" style={{ transform: `translate(${knob.dx}px, ${knob.dy}px)` }} />
          </div>
        ) : (
          <div className="touch-stick idle">
            <div className="touch-knob" />
          </div>
        )}
      </div>
      <div className="touch-buttons">
        {BUTTONS.map((b) => (
          <button
            key={b.id}
            type="button"
            className={`touch-btn ${b.cls ?? ''} ${held & b.bit ? 'held' : ''} ${b.id === 'sup' && superReady ? 'ready' : ''}`}
            data-testid={`touch-${b.id}`}
            onPointerDown={btnDown(b.bit)}
            onPointerUp={btnUp}
            onPointerCancel={btnUp}
            onContextMenu={(e) => e.preventDefault()}
          >
            {b.label}
          </button>
        ))}
      </div>
      {assist && (
        <button
          type="button"
          className={`touch-btn touch-assist ${assist.ready ? 'ready' : ''} ${held & Btn.Throw && held & Btn.Down ? 'held' : ''}`}
          data-testid="touch-assist"
          onPointerDown={btnDown(ASSIST_BITS)}
          onPointerUp={btnUp}
          onPointerCancel={btnUp}
          onContextMenu={(e) => e.preventDefault()}
        >
          {assist.label.toUpperCase()}
        </button>
      )}
      {ultimate && (
        <button
          type="button"
          className={`touch-btn touch-ultimate ${ultimate.ready ? 'ready' : ''}`}
          data-testid="touch-ultimate"
          disabled={!ultimate.ready}
          onPointerDown={btnDown(ULTIMATE_BITS)}
          onPointerUp={btnUp}
          onPointerCancel={btnUp}
          onContextMenu={(e) => e.preventDefault()}
        >
          {ultimate.label.toUpperCase()}
        </button>
      )}
      <button
        type="button"
        className="touch-pause"
        data-testid="touch-pause"
        aria-label="Pause"
        onPointerDown={(e) => {
          e.preventDefault();
          app.input.touchPause();
        }}
      >
        ❚❚
      </button>
    </div>
  );
}
