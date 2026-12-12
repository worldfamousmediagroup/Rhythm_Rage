import { describe, expect, it } from 'vitest';
import { Btn } from '../../src/combat/types';
import * as C from '../../src/combat/constants';
import { makeSim, place, run, skipIntro, tap } from './helpers';

describe('round flow', () => {
  it('starts in the intro, announces FIGHT, then hands control to players', () => {
    const sim = makeSim();
    expect(sim.phase).toBe('intro');
    const ev = run(sim, C.ROUND_INTRO_FRAMES);
    expect(ev.some((e) => e.type === 'fight')).toBe(true);
    expect(sim.phase).toBe('fight');
    expect(sim.fighters[0].state).toBe('idle');
  });

  it('ignores input during the intro', () => {
    const sim = makeSim();
    const x0 = sim.fighters[0].x;
    run(sim, 30, Btn.Right);
    expect(sim.fighters[0].x).toBe(x0);
  });

  it('counts the timer down at 60 Hz and resolves a timeout by health', () => {
    const sim = makeSim({ roundSeconds: 2 });
    skipIntro(sim);
    sim.fighters[1].health -= 100;
    const ev = run(sim, 2 * 60 + 5);
    expect(ev.some((e) => e.type === 'timeout')).toBe(true);
    expect(sim.roundWinner).toBe(0);
  });

  it('awards a draw round to both fighters on equal-health timeout', () => {
    const sim = makeSim({ roundSeconds: 1 });
    skipIntro(sim);
    const ev = run(sim, 60 + C.KO_FRAMES + 5);
    const end = ev.find((e) => e.type === 'roundEnd');
    expect(end && end.type === 'roundEnd' && end.winner).toBe(null);
    expect(sim.fighters[0].wins).toBe(1);
    expect(sim.fighters[1].wins).toBe(1);
  });

  it('KO ends the round, best of three ends the match', () => {
    const sim = makeSim();
    for (let r = 0; r < 2; r++) {
      skipIntro(sim);
      sim.fighters[1].health = 1;
      place(sim, 0, 0.9);
      tap(sim, Btn.LP);
      const ev = run(sim, 40);
      expect(ev.some((e) => e.type === 'ko')).toBe(true);
      expect(sim.fighters[1].state).toBe('ko');
      run(sim, C.KO_FRAMES + 5);
    }
    expect(sim.phase).toBe('matchOver');
    expect(sim.matchWinner).toBe(0);
    expect(sim.fighters[0].wins).toBe(2);
  });

  it('double KO gives no round winner', () => {
    const sim = makeSim();
    skipIntro(sim);
    sim.fighters[0].health = 1;
    sim.fighters[1].health = 1;
    place(sim, 0, 0.9);
    // Empress's jab is 1 frame slower, so she presses 1 frame earlier -> both active together (trade).
    const ev = [...sim.step([0, Btn.LP]), ...sim.step([Btn.LP, 0]), ...run(sim, 30)];
    const ko = ev.find((e) => e.type === 'ko');
    expect(ko && ko.type === 'ko' && ko.double).toBe(true);
    expect(sim.roundWinner).toBe(null);
  });
});

describe('movement', () => {
  it('walks forward and back, dashes on a double tap', () => {
    const sim = makeSim();
    skipIntro(sim);
    const a = sim.fighters[0];
    const x0 = a.x;
    run(sim, 10, Btn.Right);
    expect(a.x).toBeCloseTo(x0 + 10 * a.def.physics.walkForward, 5);
    run(sim, 2, 0);
    const x1 = a.x;
    run(sim, 10, Btn.Left);
    expect(a.x).toBeLessThan(x1);
    run(sim, 3, 0);
    sim.step([Btn.Right, 0]);
    sim.step([0, 0]);
    sim.step([Btn.Right, 0]);
    expect(a.state).toBe('dashF');
  });

  it('jumps with gravity and lands', () => {
    const sim = makeSim();
    skipIntro(sim);
    const a = sim.fighters[0];
    tap(sim, Btn.Up);
    run(sim, C.JUMP_SQUAT + 2);
    expect(a.state).toBe('air');
    expect(a.y).toBeGreaterThan(0);
    run(sim, 80);
    expect(a.y).toBe(0);
    expect(['idle', 'land']).toContain(a.state);
  });

  it('never lets fighters pass through each other on the ground', () => {
    const sim = makeSim();
    skipIntro(sim);
    for (let i = 0; i < 300; i++) sim.step([Btn.Right, Btn.Left]);
    const [a, b] = sim.fighters;
    expect(b.x - a.x).toBeGreaterThanOrEqual(C.PUSHBOX_W - 1e-6);
  });

  it('respects the stage walls', () => {
    const sim = makeSim();
    skipIntro(sim);
    run(sim, 600, Btn.Left, Btn.Left);
    for (const f of sim.fighters) expect(Math.abs(f.x)).toBeLessThanOrEqual(C.STAGE_HALF_WIDTH);
  });

  it('auto-faces the opponent after a cross-up', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 2, 0);
    run(sim, 2);
    expect(sim.fighters[0].facing).toBe(-1);
    expect(sim.fighters[1].facing).toBe(1);
  });
});

describe('attacks and frame data', () => {
  it('a jab is active exactly on its startup+1 frame and deals its damage', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    const lp = sim.fighters[0].def.moves.lp;
    const b = sim.fighters[1];
    const hp0 = b.health;
    sim.step([Btn.LP, 0]); // frame 1 of the move
    for (let i = 1; i < lp.startup; i++) {
      sim.step([0, 0]);
      expect(b.health).toBe(hp0);
    }
    const ev = sim.step([0, 0]);
    const hit = ev.find((e) => e.type === 'hit');
    expect(hit).toBeTruthy();
    expect(b.health).toBe(hp0 - Math.round(lp.damage * b.def.physics.defenseMul));
  });

  it('whiffs out of range', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, -3, 3);
    const ev = tap(sim, Btn.LP, 0, 20);
    expect(ev.some((e) => e.type === 'hit')).toBe(false);
    expect(ev.some((e) => e.type === 'whiff')).toBe(true);
  });

  it('applies hitstop, then hitstun', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    tap(sim, Btn.HP, 0, sim.fighters[0].def.moves.hp.startup);
    expect(sim.freeze).toBeGreaterThan(0);
    expect(sim.fighters[1].state).toBe('hitstun');
  });

  it('buffers a press made during recovery', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, -3, 3);
    tap(sim, Btn.LP);
    const lp = sim.fighters[0].def.moves.lp;
    const total = lp.startup + lp.active + lp.recovery;
    run(sim, total - 4);
    sim.step([Btn.LK, 0]); // pressed 3 frames early
    run(sim, 4);
    expect(sim.fighters[0].move?.id).toBe('lk');
  });

  it('cannot start a new normal during recovery without a cancel (no spamming)', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, -3, 3);
    tap(sim, Btn.HK);
    run(sim, 3);
    tap(sim, Btn.LP);
    expect(sim.fighters[0].move?.id).toBe('hk');
  });
});

describe('blocking', () => {
  it('standing block stops a mid, takes no damage from normals', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    run(sim, 10, 0, Btn.Block);
    const hp0 = sim.fighters[1].health;
    sim.step([Btn.LK, Btn.Block]);
    const ev = run(sim, 10, 0, Btn.Block);
    expect(ev.some((e) => e.type === 'block')).toBe(true);
    expect(sim.fighters[1].health).toBe(hp0);
  });

  it('low attacks beat standing block; crouch block stops them', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    run(sim, 10, 0, Btn.Block);
    sim.step([Btn.Down | Btn.LK, Btn.Block]);
    let ev = run(sim, 10, 0, Btn.Block);
    expect(ev.some((e) => e.type === 'hit')).toBe(true);

    const sim2 = makeSim();
    skipIntro(sim2);
    place(sim2, 0, 0.9);
    run(sim2, 10, 0, Btn.Block | Btn.Down);
    sim2.step([Btn.Down | Btn.LK, Btn.Block | Btn.Down]);
    ev = run(sim2, 10, 0, Btn.Block | Btn.Down);
    expect(ev.some((e) => e.type === 'block')).toBe(true);
  });

  it('overheads beat crouch block', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    run(sim, 10, 0, Btn.Block | Btn.Down);
    sim.step([Btn.Right | Btn.HP, Btn.Block | Btn.Down]);
    const ev = run(sim, 30, 0, Btn.Block | Btn.Down);
    expect(ev.some((e) => e.type === 'hit')).toBe(true);
  });

  it('special moves deal chip damage through block but chip cannot KO', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 1.0);
    sim.fighters[1].health = 3;
    run(sim, 10, 0, Btn.Block);
    sim.step([Btn.Special | Btn.LK, Btn.Block]);
    run(sim, 40, 0, Btn.Block);
    expect(sim.fighters[1].health).toBe(1);
  });

  it('a block pressed just before impact is a Perfect Block (no chip, meter gain)', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 1.0);
    const sk = sim.fighters[0].def.moves.specialK;
    sim.step([Btn.Special | Btn.LK, 0]);
    run(sim, sk.startup - 3);
    const ev = run(sim, 10, 0, Btn.Block);
    const blk = ev.find((e) => e.type === 'block');
    expect(blk && blk.type === 'block' && blk.perfect).toBe(true);
    expect(sim.fighters[1].health).toBe(sim.fighters[1].maxHealth);
    expect(sim.fighters[1].meter).toBeGreaterThanOrEqual(C.PERFECT_BLOCK_METER);
  });

  it('repeated blocked pressure breaks the guard', () => {
    const sim = makeSim();
    skipIntro(sim);
    let broke = false;
    for (let i = 0; i < 20 && !broke; i++) {
      place(sim, 0, 1.0);
      sim.step([Btn.Special | Btn.LK, Btn.Block]);
      const ev = run(sim, 45, 0, Btn.Block);
      broke = ev.some((e) => e.type === 'guardBreak');
    }
    expect(broke).toBe(true);
  });
});

describe('throws', () => {
  it('throws beat block and deal damage', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    run(sim, 5, 0, Btn.Block);
    const hp0 = sim.fighters[1].health;
    sim.step([Btn.Throw, Btn.Block]);
    const ev = run(sim, 60, 0, Btn.Block);
    expect(ev.some((e) => e.type === 'throw')).toBe(true);
    expect(sim.fighters[1].health).toBeLessThan(hp0);
  });

  it('can be teched by pressing throw in the window', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    sim.step([Btn.Throw, 0]);
    run(sim, 5);
    expect(sim.fighters[1].state).toBe('thrown');
    const ev = [...sim.step([0, Btn.Throw]), ...run(sim, 2)];
    expect(ev.some((e) => e.type === 'throwTech')).toBe(true);
    expect(sim.fighters[1].health).toBe(sim.fighters[1].maxHealth);
  });

  it('cannot throw an opponent in hitstun', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    const b = sim.fighters[1];
    b.setState('hitstun');
    b.stun = 30;
    sim.step([Btn.Throw, 0]);
    const ev = run(sim, 10);
    expect(ev.some((e) => e.type === 'throw')).toBe(false);
  });
});

describe('combos, scaling and anti-infinite rules', () => {
  it('chains jab into jab on hit and scales damage', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.7);
    const ev = [];
    for (let i = 0; i < 4; i++) {
      ev.push(...sim.step([Btn.LP, 0]));
      ev.push(...run(sim, 7));
    }
    const hits = ev.filter((e) => e.type === 'hit');
    expect(hits.length).toBeGreaterThanOrEqual(3);
    const dmg = hits.map((h) => (h.type === 'hit' ? h.damage : 0));
    expect(dmg[2]).toBeLessThan(dmg[0]);
    const last = hits[hits.length - 1];
    expect(last.type === 'hit' && last.combo).toBeGreaterThanOrEqual(3);
  });

  it('combo scaling never goes below the minimum', () => {
    const sim = makeSim({ training: { infiniteHealth: true, infiniteMeter: false } });
    const b = sim.fighters[1];
    place(sim, 0, 0.9);
    b.setState('hitstun');
    b.stun = 100;
    b.comboHits = 50;
    sim.step([Btn.HP, 0]);
    const ev = run(sim, 12);
    const hit = ev.find((e) => e.type === 'hit');
    const base = sim.fighters[0].def.moves.hp.damage * b.def.physics.defenseMul;
    expect(hit && hit.type === 'hit' && hit.damage).toBe(Math.round(base * C.COMBO_SCALE_MIN));
  });

  it('cancels a normal into a special on hit', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    sim.step([Btn.LK, 0]);
    run(sim, sim.fighters[0].def.moves.lk.startup + 1);
    sim.step([Btn.Special | Btn.HK, 0]);
    run(sim, 8);
    expect(sim.fighters[0].move?.id).toBe('specialK');
  });

  it('juggle limit makes an airborne victim invulnerable after 3 juggle hits', () => {
    const sim = makeSim();
    skipIntro(sim);
    const b = sim.fighters[1];
    b.setState('airHit');
    b.y = 1;
    b.juggle = C.JUGGLE_LIMIT;
    expect(b.strikeInvulnerable).toBe(true);
  });

  it('hitstun decays as a combo grows', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    const b = sim.fighters[1];
    b.setState('hitstun');
    b.stun = 100;
    b.comboHits = 10;
    sim.step([Btn.LP, 0]);
    run(sim, sim.fighters[0].def.moves.lp.startup);
    while (sim.freeze > 0) sim.step([0, 0]);
    expect(b.stun).toBeLessThan(sim.fighters[0].def.moves.lp.hitstun);
  });

  it('counter hits deal bonus damage', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 1.0);
    // P2 starts a slow HK; P1 jabs during its startup.
    sim.step([0, Btn.HK]);
    sim.step([Btn.LP, 0]);
    const ev = run(sim, 6);
    const hit = ev.find((e) => e.type === 'hit' && e.attacker === 0);
    expect(hit && hit.type === 'hit' && hit.counter).toBe(true);
  });
});

describe('specials, projectile and super', () => {
  it('Empress fires one projectile at a time', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, -4, 4);
    sim.step([0, Btn.Special | Btn.LP]);
    run(sim, 20);
    expect(sim.projectiles.length).toBe(1);
    sim.step([0, Btn.Special | Btn.LP]);
    run(sim, 20);
    expect(sim.projectiles.length).toBeLessThanOrEqual(1);
  });

  it('projectile hits and disappears', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, -2, 2);
    sim.step([0, Btn.Special | Btn.LP]);
    const ev = run(sim, 80);
    expect(ev.some((e) => e.type === 'hit' && e.attacker === 1)).toBe(true);
    expect(sim.projectiles.length).toBe(0);
  });

  it('super needs 2 meter levels and spends them', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 1.0);
    const a = sim.fighters[0];
    tap(sim, Btn.Super, 0, 5);
    expect(a.move?.kind).not.toBe('super');
    run(sim, 30);
    a.meter = 250;
    sim.step([Btn.Super, 0]);
    expect(a.move?.kind).toBe('super');
    expect(a.meter).toBe(50);
    expect(sim.freeze).toBe(C.SUPER_FREEZE);
  });

  it('Mirage Step is invulnerable through its startup', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 3);
    sim.step([Btn.Special | Btn.LP, 0]);
    run(sim, 3);
    expect(sim.fighters[0].strikeInvulnerable).toBe(true);
  });
});

describe('rhythm meter and rage mode', () => {
  it('meter grows on hit, and gives a bonus on the beat', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    const a = sim.fighters[0];
    tap(sim, Btn.LP, 0, 10);
    expect(a.meter).toBeGreaterThan(0);
  });

  it('meter never exceeds the max (RAGE level)', () => {
    const sim = makeSim();
    skipIntro(sim);
    const a = sim.fighters[0];
    a.meter = C.METER_MAX - 1;
    place(sim, 0, 0.9);
    tap(sim, Btn.HP, 0, 20);
    expect(a.meter).toBe(C.METER_MAX);
  });

  it('beat clock flags frames on the beat', () => {
    const sim = makeSim();
    let on = 0;
    for (let i = 0; i < Math.round(C.FRAMES_PER_BEAT * 10); i++) {
      sim.step([0, 0]);
      if (sim.isOnBeat()) on++;
    }
    expect(on).toBeGreaterThan(10 * (2 * C.ON_BEAT_WINDOW - 1));
    expect(on).toBeLessThan(10 * (2 * C.ON_BEAT_WINDOW + 3));
  });

  it('rage mode only activates at low health with meter, once per round', () => {
    const sim = makeSim();
    skipIntro(sim);
    const a = sim.fighters[0];
    a.meter = 200;
    tap(sim, Btn.Block | Btn.Super, 0, 2);
    expect(a.rage).toBe(0);
    a.health = Math.floor(a.maxHealth * 0.2);
    run(sim, 5);
    tap(sim, Btn.Block | Btn.Super, 0, 2);
    expect(a.rage).toBeGreaterThan(0);
    expect(a.meter).toBe(100);
    a.rage = 0;
    run(sim, 5);
    tap(sim, Btn.Block | Btn.Super, 0, 2);
    expect(a.rage).toBe(0);
  });

  it('rage mode boosts damage', () => {
    const base = makeSim();
    skipIntro(base);
    place(base, 0, 0.9);
    tap(base, Btn.HP, 0, 15);
    const d0 = base.fighters[1].maxHealth - base.fighters[1].health;

    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 0.9);
    sim.fighters[0].rage = 100;
    tap(sim, Btn.HP, 0, 15);
    const d1 = sim.fighters[1].maxHealth - sim.fighters[1].health;
    expect(d1).toBeGreaterThan(d0);
  });
});

describe('health boundaries and training', () => {
  it('health never drops below zero', () => {
    const sim = makeSim();
    skipIntro(sim);
    place(sim, 0, 1.0);
    sim.fighters[1].health = 5;
    sim.fighters[0].meter = 400;
    tap(sim, Btn.Super, 0, 80);
    expect(sim.fighters[1].health).toBe(0);
  });

  it('training mode: unlimited timer, health refills after a combo', () => {
    const sim = makeSim({ roundSeconds: 0, training: { infiniteHealth: true, infiniteMeter: true } });
    expect(sim.phase).toBe('fight');
    place(sim, 0, 0.9);
    tap(sim, Btn.HP, 0, 80);
    expect(sim.fighters[1].health).toBe(sim.fighters[1].maxHealth);
    expect(sim.fighters[0].meter).toBe(C.METER_MAX);
    run(sim, 60 * 120);
    expect(sim.phase).toBe('fight');
  });

  it('is deterministic: same inputs give the same result', () => {
    const script = (i: number): [number, number] => [
      [Btn.Right, Btn.LP, 0, Btn.Down | Btn.LK, Btn.HK, Btn.Up][i % 6],
      [Btn.Left, 0, Btn.Block, Btn.HP, Btn.Special | Btn.LP, 0][(i * 7) % 6],
    ];
    const s1 = makeSim(), s2 = makeSim();
    for (let i = 0; i < 2000; i++) {
      s1.step(script(Math.floor(i / 5)));
      s2.step(script(Math.floor(i / 5)));
    }
    expect(s1.fighters.map((f) => [f.x, f.y, f.health, f.meter])).toEqual(s2.fighters.map((f) => [f.x, f.y, f.health, f.meter]));
  });
});
