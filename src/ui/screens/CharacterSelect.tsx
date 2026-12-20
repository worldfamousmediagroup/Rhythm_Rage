import { overallRating } from '../../data/rating';
import { useEffect, useMemo, useState } from 'react';
import { app, SHOWCASE_ARENA } from '../../engine/gameApp';
import { useMenuNav } from '../hooks';
import { Portrait } from '../Portrait';
import { ROSTER, PLAYABLE, SELECTABLE, rosterArt } from '../../data/fighters';
import { DIFFICULTIES } from '../../ai/cpu';
import { ARENAS, RANDOM_ARENA, resolveArena } from '../../data/arenas';
import type { FighterDef, FighterStats } from '../../combat/types';
import { audio } from '../../audio/audioEngine';
import { personalArt } from '../../personal/personalPack';
import { CREATOR_PACK, creatorDef, creatorUnlocked as creatorUnlockedFn } from '../../data/fighters/creator';
import { LegendaryCard } from './LegendaryCard';
import { LivingArt } from '../LivingArt';
import { BACKDROP_ARENAS } from '../../data/backdropArenaList';

export type SelectMode = 'cpu' | 'versus' | 'training' | 'arcade';


export function CharacterSelect({ mode }: { mode: SelectMode }) {
  const [phase, setPhase] = useState<'p1' | 'p2' | 'options' | 'vs'>('p1');
  const [cursor, setCursor] = useState(0);
  const [picks, setPicks] = useState<[FighterDef | null, FighterDef | null]>([null, null]);
  const [costumes, setCostumes] = useState<[number, number]>([0, 0]);
  const [diff, setDiff] = useState(app.settings.difficulty);
  // Random Arena by default, so every fight lands somewhere different.
  const [arena, setArena] = useState(() => Math.max(0, ARENAS.findIndex((a) => a.id === RANDOM_ARENA)));
  const [chosenArena, setChosenArena] = useState<string | null>(null);
  const [optRow, setOptRow] = useState(0);
  const who = phase === 'p1' ? 0 : 1;

  // Computed here (not at module load) so a personal pack loaded at startup is included.
  const TILES = useMemo(() => [...ROSTER.map((r) => r.id), 'random'], []);
  const COLS = TILES.length > 8 ? 9 : 4;
  const hoveredId = TILES[cursor];
  const hovered = ROSTER.find((r) => r.id === hoveredId);
  const creatorUnlocked = creatorUnlockedFn(app.progress.unlocks);
  // the legendary exhibition: once the challenge is done, the creator can be picked as the CPU opponent
  const exhibitionOpen = !!CREATOR_PACK && !creatorUnlocked && app.progress.creator.challengeDone && mode === 'cpu' && phase === 'p2';
  const isLocked = (id: string) => {
    const r = ROSTER.find((x) => x.id === id);
    if (id === 'random') return false;
    if (r?.creator) return !creatorUnlocked && !exhibitionOpen;
    return !r?.def?.playable;
  };
  const creatorEntryDef = (r: (typeof ROSTER)[number] | undefined) =>
    r?.creator ? (exhibitionOpen ? creatorDef('legendary') : creatorDef(app.progress.creator.mode)) : r?.def;
  const hoveredDef = hovered?.creator ? (isLocked(hovered.id) ? undefined : creatorEntryDef(hovered)) : hovered?.secret ? undefined : hovered?.def;

  // Live 3D preview of the current picks / hovered fighter.
  useEffect(() => {
    const a = phase === 'p1' ? hoveredDef ?? picks[0] ?? PLAYABLE[0] : picks[0]!;
    const b = phase === 'p2' ? hoveredDef ?? picks[1] ?? PLAYABLE[1] : picks[1] ?? PLAYABLE[1];
    app.previewFighters(a, costumes[0], b, costumes[1]);
  }, [phase, hoveredDef, picks, costumes]);

  // The throne room stands behind fighter picking; once both are picked, the chosen stage is previewed instead.
  const choosingStage = phase === 'options' || phase === 'vs';
  useEffect(() => {
    const id = ARENAS[arena].id;
    app.previewArena(choosingStage && ARENAS[arena].playable && id !== RANDOM_ARENA ? id : SHOWCASE_ARENA);
  }, [arena, choosingStage]);

  // `k` is the tile to pick (a click or tap passes its own tile, so touch screens without hover pick the right fighter).
  const pick = (k = cursor, swapSide?: 0 | 1) => {
    const id = TILES[k];
    const entry = ROSTER.find((r) => r.id === id);
    let def: FighterDef | undefined;
    if (id === 'random') def = SELECTABLE[Math.floor(Math.random() * SELECTABLE.length)];
    else def = isLocked(id) ? undefined : creatorEntryDef(entry);
    if (!def || !def.playable) {
      audio.play('menuBack');
      return;
    }
    if (entry?.creator) {
      audio.play('super');
      // the exhibition is played at the challenge difficulty or higher
      if (exhibitionOpen) setDiff((x) => Math.max(x, CREATOR_PACK!.unlock.minDifficulty));
    }
    const next: [FighterDef | null, FighterDef | null] = [...picks];
    next[swapSide ?? who] = def;
    setPicks(next);
    if (swapSide !== undefined) {
      // already at the match options: just swap that side's fighter and stay here
      audio.play('menuConfirm');
      setCostumes((cs) => (swapSide === 0 ? [0, cs[1]] : [cs[0], 0]));
      return;
    }
    if (phase === 'p1' && mode === 'arcade') {
      // Arcade: the ladder picks the opponents
      setPhase('options');
      setOptRow(0);
    } else if (phase === 'p1') {
      setPhase('p2');
      setCursor(Math.min(1, PLAYABLE.length - 1));
    } else setPhase('options');
  };

  /** Go back and choose a different fighter for one side; the cursor starts on that side's current pick. */
  const repick = (side: 0 | 1) => {
    audio.play('menuBack');
    const at = picks[side] ? TILES.indexOf(picks[side]!.id) : -1;
    if (at >= 0) setCursor(at);
    setPhase(side === 0 ? 'p1' : 'p2');
  };

  const cycleCostume = (dir: number) => {
    const def = phase === 'options' ? null : hoveredDef ?? picks[who];
    if (!def) return;
    const n = def.costumes.length;
    const c: [number, number] = [...costumes];
    c[who] = (c[who] + dir + n) % n;
    setCostumes(c);
  };

  const start = () => {
    if (mode === 'arcade') {
      app.updateSettings({ difficulty: diff });
      app.startArcade(picks[0]!, costumes[0], diff);
      return;
    }
    const arenaId = resolveArena(ARENAS[arena].id);
    setChosenArena(arenaId);
    setPhase('vs');
    setTimeout(() => {
      app.updateSettings({ difficulty: diff });
      app.startMatch({
        mode,
        p1: picks[0]!,
        p2: picks[1]!,
        costumes,
        difficulty: diff,
        roundsToWin: app.settings.roundsToWin,
        roundSeconds: app.settings.roundSeconds,
        seed: Math.floor(Math.random() * 1e9),
        arena: arenaId,
      });
    }, 1700);
  };

  // fighting the creator before he is unlocked (the exhibition) keeps the challenge difficulty
  const exhibitionMin = CREATOR_PACK && picks[1]?.id === CREATOR_PACK.id && !creatorUnlocked ? CREATOR_PACK.unlock.minDifficulty : 0;
  const optRows = mode === 'versus' ? ['arena', 'fight'] : mode === 'arcade' ? ['difficulty', 'fight'] : ['difficulty', 'arena', 'fight'];

  useMenuNav(
    {
      left: () => {
        if (phase === 'options') {
          const r = optRows[optRow];
          if (r === 'difficulty') setDiff((d) => Math.max(exhibitionMin, d - 1));
          if (r === 'arena') setArena((x) => (x + ARENAS.length - 1) % ARENAS.length);
        } else setCursor((c) => (c + TILES.length - 1) % TILES.length);
      },
      right: () => {
        if (phase === 'options') {
          const r = optRows[optRow];
          if (r === 'difficulty') setDiff((d) => Math.min(DIFFICULTIES.length - 1, d + 1));
          if (r === 'arena') setArena((x) => (x + 1) % ARENAS.length);
        } else setCursor((c) => (c + 1) % TILES.length);
      },
      up: () => (phase === 'options' ? setOptRow((r) => Math.max(0, r - 1)) : setCursor((c) => (c - COLS + TILES.length) % TILES.length)),
      down: () => (phase === 'options' ? setOptRow((r) => Math.min(optRows.length - 1, r + 1)) : setCursor((c) => (c + COLS) % TILES.length)),
      confirm: () => {
        if (phase === 'p1' || phase === 'p2') pick();
        else if (phase === 'options') {
          if (optRows[optRow] === 'fight') {
            if (ARENAS[arena].playable) start();
            else audio.play('menuBack');
          } else setOptRow(optRows.length - 1);
        }
      },
      back: () => {
        if (phase === 'p1') app.go('menu');
        else if (phase === 'p2') repick(0);
        else if (phase === 'options') repick(mode === 'arcade' ? 0 : 1);
      },
    },
    phase !== 'vs',
  );

  // Costume cycling: C key or controller Triangle / Y.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyC') cycleCostume(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const showDef = phase === 'p1' || phase === 'p2' ? hoveredDef : null;
  const p2Label = mode === 'cpu' ? 'CPU' : mode === 'training' ? 'DUMMY' : mode === 'arcade' ? 'RIVALS' : 'PLAYER 2';

  return (
    <div className="select-screen" data-testid="character-select">
      {choosingStage && <SelectBackdrop arenaId={ARENAS[arena].id} />}
      <StageArt def={picks[0] ?? (phase === 'p1' ? hoveredDef ?? null : null)} side="left" picked={!!picks[0]} />
      <StageArt def={picks[1] ?? (phase === 'p2' ? hoveredDef ?? null : null)} side="right" picked={!!picks[1]} />
      <div className="select-header">
        <div className="select-title">SELECT YOUR FIGHTER</div>
        <div className="select-mode">{mode === 'cpu' ? 'PLAY NOW · VS CPU' : mode === 'versus' ? 'LOCAL VERSUS' : mode === 'arcade' ? 'ARCADE · 6 RIVALS + FINAL BOSS' : 'TRAINING'}</div>
      </div>
      <div className="select-sides">
        <SidePanel label="PLAYER 1" def={picks[0] ?? (phase === 'p1' ? hoveredDef ?? null : null)} active={phase === 'p1'} costume={costumes[0]} side="left" />
        <SidePanel label={p2Label} def={picks[1] ?? (phase === 'p2' ? hoveredDef ?? null : null)} active={phase === 'p2'} costume={costumes[1]} side="right" />
      </div>
      <div className={`select-grid ${COLS > 4 ? 'compact' : ''}`}>
        {TILES.map((id, k) => {
          const r = ROSTER.find((x) => x.id === id);
          const locked = isLocked(id);
          return (
            <div
              key={id}
              className={`tile ${k === cursor && phase !== 'options' && phase !== 'vs' ? `cursor p${who + 1}` : ''} ${locked ? 'locked' : ''}`}
              onMouseEnter={() => phase !== 'options' && setCursor(k)}
              onClick={() => {
                if (phase === 'p1' || phase === 'p2') {
                  setCursor(k);
                  pick(k);
                } else if (phase === 'options') {
                  // after picking, clicking another fighter switches your own (Player 1) pick
                  setCursor(k);
                  pick(k, 0);
                }
              }}
              data-testid={`tile-${id}`}
            >
              {id === 'random' ? <div className="random-tile">?</div> : <Portrait id={id} locked={locked} />}
              <div className={`tile-name ${r?.creator ? 'legend' : ''}`}>{id === 'random' ? 'RANDOM' : r?.secret && !(r.creator && (creatorUnlocked || app.progress.creator.challengeDone)) ? '???' : r?.name}</div>
              {picks[0]?.id === id && <div className="pick-badge p1">P1</div>}
              {picks[1]?.id === id && <div className="pick-badge p2">{mode === 'cpu' ? 'CPU' : 'P2'}</div>}
            </div>
          );
        })}
      </div>
      {/* the legendary card only explains how to unlock him; once unlocked he gets the same panel as everyone else */}
      {(phase === 'p1' || phase === 'p2') && hovered?.creator && CREATOR_PACK && !creatorUnlocked && (
        <LegendaryCard
          pack={CREATOR_PACK}
          def={hoveredDef ?? null}
          unlocked={creatorUnlocked}
          exhibition={exhibitionOpen}
          progress={app.progress.creator}
          costume={costumes[who]}
          onCostume={(ci: number) => setCostumes((cs) => (who === 0 ? [ci, cs[1]] : [cs[0], ci]))}
        />
      )}
      {showDef && !(hovered?.creator && !creatorUnlocked && (phase === 'p1' || phase === 'p2')) && (
        <div className="select-info">
          <div className="info-name">{showDef.name}</div>
          <div className="info-style">{showDef.style}</div>
          {ROSTER.find((r) => r.id === showDef.id)?.standIn && <div className="info-sig stand-in-note">STAND-IN · {showDef.title.replace('Stand-in kit: ', '')}</div>}
          <div className="info-sig">
            SIGNATURE: <b>{showDef.signature}</b>
          </div>
          <Stats stats={showDef.stats} overall={overallRating(showDef)} />
          <div className="costume-row">
            COSTUME:{' '}
            {showDef.costumes.map((c, ci) => (
              <button key={c.id} className={`costume-btn ${costumes[who] === ci ? 'on' : ''}`} onClick={() => setCostumes((cs) => (who === 0 ? [ci, cs[1]] : [cs[0], ci]))}>
                {c.name}
              </button>
            ))}
            <span className="hint"> (C to cycle)</span>
          </div>
        </div>
      )}
      {!showDef && hovered && (!hovered.def || hovered.secret) && !hovered.creator && phase !== 'options' && phase !== 'vs' && (
        <div className="select-info">
          <div className="info-name">{hovered.secret ? '???' : hovered.name}</div>
          <div className="info-style">{hovered.secret ? 'Secret final boss' : hovered.archetype}</div>
          {!hovered.secret && (
            <div className="info-sig">
              SUPER: <b>{hovered.superName}</b>
            </div>
          )}
          <div className="info-sig">{hovered.secret ? 'Not selectable. Face him at the top of the Arcade ladder.' : 'Coming soon. Not playable until this fighter is fully built.'}</div>
        </div>
      )}
      {(phase === 'p2' || phase === 'options') && (
        <div className="change-picks">
          <button className="change-pick" onClick={() => repick(0)} data-testid="change-p1">
            ◀ CHANGE PLAYER 1
          </button>
          {phase === 'options' && mode !== 'arcade' && (
            <button className="change-pick" onClick={() => repick(1)} data-testid="change-p2">
              CHANGE {p2Label} ▶
            </button>
          )}
        </div>
      )}
      {phase === 'options' && (
        <div className="select-options" data-testid="match-options">
          {optRows.includes('difficulty') && (
            <OptRow active={optRows[optRow] === 'difficulty'} label="CPU DIFFICULTY" value={DIFFICULTIES[diff].name} onPrev={() => setDiff((d) => Math.max(exhibitionMin, d - 1))} onNext={() => setDiff((d) => Math.min(DIFFICULTIES.length - 1, d + 1))} />
          )}
          {optRows.includes('arena') && <OptRow
            active={optRows[optRow] === 'arena'}
            label="ARENA"
            value={ARENAS[arena].name + (ARENAS[arena].playable ? '' : ' (COMING SOON)')}
            onPrev={() => setArena((x) => (x + ARENAS.length - 1) % ARENAS.length)}
            onNext={() => setArena((x) => (x + 1) % ARENAS.length)}
          />}
          <button className={`fight-btn ${optRows[optRow] === 'fight' ? 'active' : ''}`} onClick={() => ARENAS[arena].playable && start()} data-testid="fight-button">
            {mode === 'arcade' ? 'START ARCADE' : 'FIGHT'}
          </button>
          <div className="swap-hint">Click any fighter to switch yours</div>
        </div>
      )}
      {phase === 'vs' && picks[0] && picks[1] && (
        <div className="vs-splash">
          <div className="vs-left">
            <VsArt id={picks[0].id} />
            <div className="vs-name">{picks[0].name}</div>
          </div>
          <div className="vs-mark">VS</div>
          <div className="vs-right">
            <VsArt id={picks[1].id} flip />
            <div className="vs-name">{picks[1].name}</div>
          </div>
          <div className="vs-arena">{(ARENAS.find((a) => a.id === chosenArena) ?? ARENAS[arena]).name.toUpperCase()}</div>
        </div>
      )}
      <div className="hint select-hint">Arrows / D-pad to move · Enter / J / Cross to confirm · Esc / K / Circle to go back and change your fighter</div>
    </div>
  );
}

function SidePanel({ label, def, active, costume, side }: { label: string; def: FighterDef | null; active: boolean; costume: number; side: 'left' | 'right' }) {
  return (
    <div className={`side-panel ${side} ${active ? 'active' : ''}`}>
      <div className="side-label">{label}</div>
      <div className="side-name">{def?.name ?? '—'}</div>
      {def && <div className="side-costume">{def.costumes[costume]?.name}</div>}
    </div>
  );
}

/** The picked (or highlighted) fighter's full artwork, standing large behind the select screen in place of the 3D figures. */
function StageArt({ def, side, picked }: { def: FighterDef | null; side: 'left' | 'right'; picked: boolean }) {
  const pp = personalArt(def?.id);
  const art = pp?.art[0] ?? rosterArt(def?.id)?.full;
  if (!art || !def) return null;
  // Legendary fighters get a spotlight moment when picked: the art steps forward in a gold glow with their entrance line.
  const legend = !!def.legend;
  const quote = picked && legend ? def.quotes?.entrance[0] : undefined;
  return (
    <>
      <LivingArt src={art} picked={picked} className={`stage-art ${side} ${picked ? 'picked' : ''} ${legend ? 'legend' : ''}`} testId={`stage-art-${side}`} reducedMotion={app.settings.reducedMotion} />
      {quote && (
        <div key={`q:${def.id}`} className={`stage-quote ${side}`} data-testid={`stage-quote-${side}`}>
          “{quote}”<span>{def.name}</span>
        </div>
      )}
    </>
  );
}

/** VS screen art: the personal pack's action pose when there is one, else the portrait. */
function VsArt({ id, flip = false }: { id: string; flip?: boolean }) {
  const pp = personalArt(id);
  const src = pp?.art[pp.art.length - 1] ?? rosterArt(id)?.full;
  if (!src) return <Portrait id={id} flip={flip} />;
  return <img className="portrait vs-art" src={src} alt="" draggable={false} style={flip ? { transform: 'scaleX(-1)' } : undefined} />;
}

function OptRow({ label, value, active, onPrev, onNext }: { label: string; value: string; active: boolean; onPrev: () => void; onNext: () => void }) {
  return (
    <div className={`opt-row ${active ? 'active' : ''}`}>
      <span className="opt-label">{label}</span>
      <button className="arrow" onClick={onPrev}>
        ◀
      </button>
      <span className="opt-value">{value}</span>
      <button className="arrow" onClick={onNext}>
        ▶
      </button>
    </div>
  );
}

export function Stats({ stats, overall }: { stats: FighterStats; overall?: number }) {
  const rows: [string, number][] = [
    ['POWER', stats.power],
    ['SPEED', stats.speed],
    ['DEFENSE', stats.defense],
    ['TECHNIQUE', stats.technique],
    ['AGILITY', stats.agility],
    ['SPECIAL', stats.special],
  ];
  return (
    <div className="stats">
      {overall !== undefined && (
        <div className="stat-ovr" data-testid="stat-ovr">
          <b>{overall}</b> OVR
        </div>
      )}
      {rows.map(([k, v]) => (
        <div className="stat" key={k}>
          <span className="stat-k">{k}</span>
          <span className="stat-bar">
            {Array.from({ length: 10 }, (_, i) => (
              <i key={i} className={i < v ? 'on' : ''} />
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Painted backdrop behind the stage options, when the chosen arena is one of the painted ones. */
function SelectBackdrop({ arenaId }: { arenaId: string }) {
  const painted = BACKDROP_ARENAS.find((a) => a.id === arenaId);
  if (!painted) return null;
  return <div key={painted.id} className="select-backdrop" style={{ backgroundImage: `url(${import.meta.env.BASE_URL}${painted.image})` }} data-testid="select-backdrop" />;
}
