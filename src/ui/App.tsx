import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { app } from '../engine/gameApp';
import { audio } from '../audio/audioEngine';
import { useApp } from './hooks';
import { Logo } from './Logo';
import { MainMenu } from './screens/MainMenu';
import { CharacterSelect, type SelectMode } from './screens/CharacterSelect';
import { Hud } from './screens/Hud';
import { PauseMenu } from './screens/PauseMenu';
import { Results } from './screens/Results';
import { SettingsScreen } from './screens/SettingsScreen';
import { FinishersScreen, loadFinisherOverrides } from './screens/FinishersScreen';
import { FightersScreen } from './screens/FightersScreen';
import { ArcadeScreen } from './screens/ArcadeScreen';
import { Credits } from './screens/Credits';
import { PLAYABLE } from '../data/fighters';
import { OWNER_TOOLS } from '../dev/ownerTools';

// Apply any saved developer overrides for Final Judgments once at startup.
loadFinisherOverrides();


/** Developer-only balancing tool: not part of production builds. */
const BalanceScreen = import.meta.env.DEV ? lazy(() => import('./screens/BalanceScreen')) : null;
/** Owner panel for the creator fighter: dev builds and the owner's private build only. */
const OwnerPanel = OWNER_TOOLS ? lazy(() => import('./screens/OwnerPanel')) : null;

const TIPS = [
  'Hold BLOCK (Space) to guard. Hold DOWN + BLOCK to stop low attacks.',
  'Overheads (Forward + Heavy Punch) beat a crouching guard.',
  'Throws (U) beat blocking. Press Throw right as you are grabbed to tech.',
  'Special (O) + a punch or kick performs your fighter’s special moves.',
  'Taking damage builds Revenge Meter. BLOCK + THROW while being hit fires a Revenge Breaker.',
  'Super (P) costs two Revenge Meter levels. Below 20% health, BLOCK + SUPER triggers Overthrow Mode once per match.',
  'Double-tap forward or back to dash.',
];

export function App() {
  const a = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [load, setLoad] = useState({ p: 0, label: 'Loading' });
  const [error, setError] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState<SelectMode>('cpu');
  const [tip, setTip] = useState(0);

  useEffect(() => {
    let started = false;
    if (!canvasRef.current || app.renderer) return;
    started = true;
    app.init(canvasRef.current, (p, label) => setLoad({ p, label })).catch((e) => {
      console.error(e);
      setError(String(e?.message ?? e));
    });
    const id = setInterval(() => setTip((t) => (t + 1) % TIPS.length), 3500);
    return () => {
      clearInterval(id);
      void started;
    };
  }, []);

  useUiZoom();
  const screen = a.screen;
  return (
    <div className={`app screen-${screen}`}>
      <canvas ref={canvasRef} className="game-canvas" data-testid="game-canvas" />
      <div className="scanlines" />
      {error && (
        <div className="fatal">
          <h2>Graphics could not start</h2>
          <p>{error}</p>
          <p>This game needs WebGPU or WebGL 2. Try the latest Chrome, Edge or Firefox with hardware acceleration enabled.</p>
        </div>
      )}
      {screen === 'loading' && !error && (
        <div className="loading">
          <Logo size={0.6} />
          <div className="load-bar">
            <div className="load-fill" style={{ width: `${load.p * 100}%` }} />
          </div>
          <div className="load-label">{load.label}…</div>
          <div className="load-tip">TIP: {TIPS[tip]}</div>
        </div>
      )}
      {screen === 'title' && <Title />}
      {screen === 'menu' && (
        <MainMenu
          onSelect={(mode) => {
            setSelectMode(mode);
            app.go('select');
          }}
        />
      )}
      {screen === 'select' && <CharacterSelect mode={selectMode} />}
      {screen === 'battle' && a.session && (
        <>
          <Hud />
          {a.session.paused && <PauseMenu />}
          {a.session.sim.phase === 'matchOver' && a.resultsReady && <Results onCharacterSelect={() => app.go('select')} />}
        </>
      )}
      {screen === 'arcade' && <ArcadeScreen />}
      {screen === 'settings' && <SettingsScreen onBack={() => app.go('menu')} />}
      {screen === 'fighters' && <FightersScreen onBack={() => app.go('menu')} />}
      {screen === 'finishers' && <FinishersScreen onBack={() => app.go('menu')} />}
      {screen === 'credits' && <Credits onBack={() => app.go('menu')} />}
      {BalanceScreen && screen === 'balance' && (
        <Suspense fallback={null}>
          <BalanceScreen onBack={() => app.go('menu')} />
        </Suspense>
      )}
      {OwnerPanel && screen === 'owner' && (
        <Suspense fallback={null}>
          <OwnerPanel onBack={() => app.go('menu')} />
        </Suspense>
      )}
      {app.padNotice && (
        <div className="pad-toast" data-testid="pad-toast">
          🎮 {app.padNotice}
        </div>
      )}
      {a.settings.showFps && <FpsCounter />}
      <div className="rotate-prompt" data-testid="rotate-prompt">
        <div className="rotate-phone" />
        <b>TURN YOUR DEVICE SIDEWAYS</b>
        <span>OVERTHROWN plays in landscape.</span>
      </div>
    </div>
  );
}

function Title() {
  useEffect(() => {
    // Browsers only allow audio to start inside a user gesture handler.
    const gesture = () => audio.unlock();
    window.addEventListener('keydown', gesture, { once: true });
    window.addEventListener('pointerdown', gesture, { once: true });
    let raf = 0;
    const poll = () => {
      const p = app.input.takeAnyPress();
      if (!p) {
        raf = requestAnimationFrame(poll);
        return;
      }
      audio.unlock();
      audio.setMood('menu');
      app.input.menuPoll(); // consume, so the menu does not also see this press
      // Developer fast start: Shift + Enter jumps straight into a CPU match.
      if (p.shift && p.code === 'Enter') {
        app.startMatch({ mode: 'cpu', p1: PLAYABLE[0], p2: PLAYABLE[1], costumes: [0, 0], difficulty: app.settings.difficulty, roundsToWin: app.settings.roundsToWin, roundSeconds: app.settings.roundSeconds });
        return;
      }
      app.go('menu');
    };
    raf = requestAnimationFrame(poll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', gesture);
      window.removeEventListener('pointerdown', gesture);
    };
  }, []);
  return (
    <div className="title-screen" data-testid="title">
      <div className="title-logo">
        <Logo />
      </div>
      <div className="press-start">PRESS ANY BUTTON</div>
      <div className="title-foot">
        Private development prototype · Original characters · Shift+Enter = fast start
      </div>
    </div>
  );
}

/**
 * Scales the menus and HUD down on screens smaller than the 1280x720 layout (phones, small tablets),
 * through the --ui-zoom CSS variable. The 3D view always fills the screen at full resolution.
 */
function useUiZoom() {
  useEffect(() => {
    const apply = () => {
      const z = Math.min(1, window.innerWidth / 1280, window.innerHeight / 720);
      document.documentElement.style.setProperty('--ui-zoom', z.toFixed(3));
    };
    apply();
    window.addEventListener('resize', apply);
    window.addEventListener('orientationchange', apply);
    return () => {
      window.removeEventListener('resize', apply);
      window.removeEventListener('orientationchange', apply);
    };
  }, []);
}

function FpsCounter() {
  const [fps, setFps] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setFps(app.renderer?.fps ?? 0), 500);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="fps">
      {fps.toFixed(0)} FPS · {app.frameMs.toFixed(1)} ms · {app.renderer?.backend}
    </div>
  );
}
