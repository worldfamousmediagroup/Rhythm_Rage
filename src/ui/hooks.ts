import { useEffect, useReducer, useRef } from 'react';
import { app } from '../engine/gameApp';
import { audio } from '../audio/audioEngine';

/** Re-render when the GameApp emits a change. */
export function useApp() {
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => app.subscribe(force), []);
  return app;
}

export interface NavHandlers {
  up?: () => void;
  down?: () => void;
  left?: () => void;
  right?: () => void;
  confirm?: () => void;
  back?: () => void;
}

/** Keyboard/gamepad menu navigation, polled each animation frame. */
export function useMenuNav(handlers: NavHandlers, enabled = true) {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    app.input.menuPoll(); // swallow the press that opened this screen
    const loop = () => {
      const n = app.input.menuPoll();
      const h = ref.current;
      if (n.up && h.up) { audio.play('menuMove'); h.up(); }
      if (n.down && h.down) { audio.play('menuMove'); h.down(); }
      if (n.left && h.left) { audio.play('menuMove'); h.left(); }
      if (n.right && h.right) { audio.play('menuMove'); h.right(); }
      if (n.confirm && h.confirm) { audio.play('menuConfirm'); h.confirm(); }
      if (n.back && h.back) { audio.play('menuBack'); h.back(); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [enabled]);
}

/** Re-render on every animation frame (HUD). */
export function useFrame(enabled = true) {
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    const loop = () => {
      force();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [enabled]);
}
