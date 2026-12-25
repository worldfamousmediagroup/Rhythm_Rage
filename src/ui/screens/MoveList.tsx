import { useEffect, useState } from 'react';
import type { FighterDef, MoveData, MoveMap } from '../../combat/types';
import { useMenuNav } from '../hooks';
import { app } from '../../engine/gameApp';
import { DEFAULT_KEYS_P1, DEFAULT_PAD, keyLabel, padFamily, type Action } from '../../input/bindings';
import { RAGE_HEALTH_THRESHOLD } from '../../combat/constants';

/** One input token: a direction or a button action. */
type Tok = 'down' | 'fwd' | 'back' | Action;

const SLOT_INPUT: Record<keyof MoveMap, Tok[]> = {
  lp: ['LP'], hp: ['HP'], lk: ['LK'], hk: ['HK'],
  crLp: ['down', 'LP'], crLk: ['down', 'LK'], crHp: ['down', 'HP'], crHk: ['down', 'HK'], fHp: ['fwd', 'HP'],
  jLp: ['Up', 'LP'], jHp: ['Up', 'HP'], jLk: ['Up', 'LK'], jHk: ['Up', 'HK'],
  throw: ['Throw'], throwB: ['back', 'Throw'],
  specialP: ['Special', 'LP'], specialK: ['Special', 'LK'], specialPB: ['back', 'Special', 'LP'], specialKB: ['back', 'Special', 'LK'],
  exP: ['fwd', 'Special', 'LP'], exK: ['fwd', 'Special', 'LK'],
  counterP: ['Block', 'LP'], counterK: ['Block', 'LK'],
  crownBreaker: ['HP', 'HK'],
  abilityHeal: ['Block', 'Special'], abilityBuff: ['Special', 'Throw'], assist: ['down', 'Special', 'Throw'],
  super: ['Super'],
  ultimate: ['Super', 'Special'],
};

type Device = 'keyboard' | 'playstation' | 'xbox';

const PS: Record<number, string> = { 0: '✕', 1: '○', 2: '□', 3: '△', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2' };
const XB: Record<number, string> = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT' };
const PS_CLASS: Record<number, string> = { 0: 'ps-cross', 1: 'ps-circle', 2: 'ps-square', 3: 'ps-triangle' };
const XB_CLASS: Record<number, string> = { 0: 'xb-a', 1: 'xb-b', 2: 'xb-x', 3: 'xb-y' };

function Token({ t, dev }: { t: Tok; dev: Device }) {
  const arrow = { down: '↓', fwd: '→', back: '←', Up: '↑' } as Record<string, string>;
  if (arrow[t]) return <span className="tok dir">{arrow[t]}</span>;
  if (dev === 'keyboard') {
    const binds = app.input?.keyBindings?.[0] ?? DEFAULT_KEYS_P1;
    const code = binds[t as Action]?.[0] ?? DEFAULT_KEYS_P1[t as Action][0];
    return <span className="tok key">{keyLabel(code)}</span>;
  }
  const pad = app.input?.padBindings ?? DEFAULT_PAD;
  const btns: number[] = t === 'Super' ? pad.Super[0] : (pad[t as Exclude<Action, 'Up' | 'Down' | 'Left' | 'Right' | 'Super'>] ?? []).slice(0, 1);
  return (
    <>
      {btns.map((b, i) => (
        <span key={i} className={`tok pad ${dev === 'playstation' ? PS_CLASS[b] ?? '' : XB_CLASS[b] ?? ''}`}>
          {(dev === 'playstation' ? PS : XB)[b] ?? `B${b}`}
        </span>
      ))}
    </>
  );
}

function Inputs({ toks, dev }: { toks: Tok[]; dev: Device }) {
  return (
    <span className="inputs">
      {toks.map((t, i) => (
        <span key={i}>
          {i > 0 && <span className="plus">+</span>}
          <Token t={t} dev={dev} />
        </span>
      ))}
    </span>
  );
}

const SECTIONS: { title: string; slots: (keyof MoveMap)[] }[] = [
  { title: 'BASIC ATTACKS', slots: ['lp', 'hp', 'lk', 'hk', 'crLp', 'crLk', 'crHp', 'crHk', 'fHp'] },
  { title: 'AIR ATTACKS', slots: ['jLp', 'jHp', 'jLk', 'jHk'] },
  { title: 'SPECIAL ATTACKS', slots: ['specialP', 'specialK', 'specialPB', 'specialKB'] },
  { title: 'ENHANCED SPECIALS (1 METER LEVEL)', slots: ['exP', 'exK'] },
  { title: 'CINEMATIC SUPER (2 METER LEVELS)', slots: ['super'] },
  { title: 'ULTIMATE (FULL METER, ONCE PER ROUND)', slots: ['ultimate'] },
  { title: 'THROWS', slots: ['throw', 'throwB'] },
  { title: 'COUNTERS', slots: ['counterP', 'counterK'] },
  { title: 'LEGENDARY ABILITIES (1 METER LEVEL, ONCE PER ROUND)', slots: ['abilityHeal', 'abilityBuff'] },
  { title: 'COMPANION ASSIST (NO METER, 25 S COOLDOWN)', slots: ['assist'] },
];

/** Frame advantage on block (positive = attacker recovers first). */
function onBlock(m: MoveData): string {
  if (m.kind === 'throw' || m.grab || m.kind === 'counter' || m.projectile || m.damage === 0) return '—';
  const adv = m.blockstun - (m.recovery + Math.max(0, m.active - 1));
  return adv > 0 ? `+${adv}` : `${adv}`;
}

function detail(m: MoveData): string {
  const t: string[] = [];
  if (m.projectile) t.push('projectile');
  if (m.heal) t.push(`restores ${Math.round(m.heal.fraction * 100)}% health, ${m.heal.usesPerRound}× per round`);
  if (m.empower) t.push(`+${Math.round((m.empower.damageMul - 1) * 100)}% damage, ${Math.round(m.empower.damageReduction * 100)}% less damage taken for ${Math.round(m.empower.frames / 60)} s`);
  if (m.meterCost && (m.heal || m.empower)) t.push(`costs ${m.meterCost / 100} meter level`);
  if (m.hits) t.push(`${m.hits} hits`);
  if (m.launch) t.push('launches');
  if (m.knockdown) t.push('knockdown');
  if (m.invuln) t.push(`invincible ${m.invuln[0]}-${m.invuln[1]}`);
  if (m.armor) t.push(`armour ${m.armor[0]}-${m.armor[1]}`);
  if (m.grab) t.push('unblockable grab');
  if (m.teleport) t.push(m.teleport === 'behind' ? 'teleports behind' : 'teleports away');
  if (m.swapSides) t.push('switches sides');
  if (m.counter) t.push(`catches ${m.counter.levels.join('/')} attacks`);
  if (m.level === 'low') t.push('hit low');
  if (m.level === 'overhead') t.push('overhead');
  return t.join(', ');
}

export function MoveList({ def, onBack }: { def: FighterDef; onBack: () => void }) {
  const [dev, setDev] = useState<Device>(() => {
    const pad = app.input?.devices?.find((d) => d.kind === 'gamepad');
    if (!pad || pad.kind !== 'gamepad') return 'keyboard';
    const gp = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads()[pad.index] : null;
    return gp ? padFamily(gp.id) : 'xbox';
  });
  const [tab, setTab] = useState<'moves' | 'combos'>('moves');
  const cycle = () => setDev((d) => (d === 'keyboard' ? 'playstation' : d === 'playstation' ? 'xbox' : 'keyboard'));
  useMenuNav({ back: onBack, confirm: onBack, left: () => setTab('moves'), right: () => setTab('combos'), up: cycle, down: cycle });
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === 'KeyC') cycle();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const mm = def.moveMap;
  const name = (id: string) => def.moves[id]?.name ?? id;
  const slotOf = (id: string) => (Object.keys(mm) as (keyof MoveMap)[]).find((k) => mm[k] === id);

  return (
    <div className="pause-box wide movelist" data-testid="move-list">
      <div className="pause-title">
        {def.name} · MOVE LIST
        <span className="ml-tabs">
          <button className={tab === 'moves' ? 'on' : ''} onClick={() => setTab('moves')} data-testid="ml-tab-moves">MOVES</button>
          <button className={tab === 'combos' ? 'on' : ''} onClick={() => setTab('combos')} data-testid="ml-tab-combos">COMBOS</button>
          <button className="dev" onClick={cycle} data-testid="ml-device">{dev === 'keyboard' ? 'KEYBOARD' : dev === 'playstation' ? 'PLAYSTATION' : 'XBOX'}</button>
        </span>
      </div>
      <div className="ml-scroll">
        {tab === 'moves' &&
          SECTIONS.map((sec) => {
            const rows = sec.slots.filter((s) => mm[s] && def.moves[mm[s]!]);
            if (!rows.length) return null;
            return (
              <table key={sec.title}>
                <thead>
                  <tr>
                    <th>{sec.title}</th>
                    <th>INPUT</th>
                    <th>START</th>
                    <th>ACTIVE</th>
                    <th>RECOV</th>
                    <th>ON BLOCK</th>
                    <th>DMG</th>
                    <th>NOTES</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => {
                    const m = def.moves[mm[s]!];
                    return (
                      <tr key={s} className={m.kind === 'special' || m.kind === 'super' ? 'special' : ''}>
                        <td>{m.name}</td>
                        <td>
                          <Inputs toks={SLOT_INPUT[s]} dev={dev} />
                        </td>
                        <td>{m.startup}</td>
                        <td>{m.active}</td>
                        <td>{m.recovery}</td>
                        <td>{onBlock(m)}</td>
                        <td>{m.projectile?.damageFrac ? `${Math.round((m.projectile.damageFrac + (def.moves[m.projectile.companion?.followUp ?? '']?.damageFrac ?? 0) + (def.moves[def.moves[m.projectile.companion?.followUp ?? '']?.next ?? '']?.damageFrac ?? 0)) * 100)}% HP` : m.projectile ? m.projectile.damage : m.counter ? def.moves[m.counter.followUp]?.damage : m.hits ? `${m.damage}×${m.hits}` : m.damage}</td>
                        <td className="ml-notes">{detail(m)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            );
          })}
        {tab === 'moves' && (
          <div className="ml-extra">
            {def.rageMode && (
              <div>
                <b>OVERTHROW MODE · {def.rageMode.name.toUpperCase()}</b>: <Inputs toks={['Block', 'Super']} dev={dev} /> at {Math.round(RAGE_HEALTH_THRESHOLD * 100)}% health or less with 1 meter
                level, once per round. {def.rageMode.desc}
              </div>
            )}
            {def.legend?.scars && (
              <div>
                <b>PASSIVE · BEAUTIFUL SCARS</b>: {Math.round(def.legend.scars.ratio * 100)}% of the damage he takes becomes Revenge Meter, up to {def.legend.scars.capPerRound / 100} meter level per round.
              </div>
            )}
            {def.legend && (
              <div>
                <b>LEGENDARY MODIFIERS</b>: health {Math.round(def.physics.maxHealth / 10)}%, damage {Math.round(def.legend.damageMul * 100)}%, speed {Math.round(def.legend.speedMul * 100)}%, damage taken −{Math.round(def.legend.damageReduction * 100)}%, meter {Math.round((def.tuning?.meterGainMul ?? 1) * 100)}%, counters {Math.round(def.legend.counterDamageMul * 100)}%.
              </div>
            )}
            {def.finalNote && (
              <div>
                <b>FINISHER · {def.finalNote.name.toUpperCase()}</b>: press <Inputs toks={['Super']} dev={dev} /> when "NOW DO THEM DIRTY!" flashes after the deciding K.O. {def.finalNote.desc}
              </div>
            )}
            <div className="hint">Dash: double-tap forward or back. Revenge Meter: RISE → DEFY → REVOLT → REIGN. Block + Throw while being hit: Revenge Breaker (2 levels, once per round). HP + HK: Crown Breaker. C or ↑/↓ switches keyboard / PlayStation / Xbox buttons.</div>
          </div>
        )}
        {tab === 'combos' && (
          <table data-testid="combo-list">
            <thead>
              <tr>
                <th>COMBO</th>
                <th>INPUTS</th>
                <th>NOTES</th>
              </tr>
            </thead>
            <tbody>
              {(def.combos ?? []).map((c) => (
                <tr key={c.name}>
                  <td>{c.name}</td>
                  <td>
                    {c.route.map((id, i) => (
                      <span key={i} className="combo-step">
                        {i > 0 && <span className="then">›</span>}
                        <Inputs toks={SLOT_INPUT[slotOf(id) ?? 'lp']} dev={dev} />
                        <span className="step-name">{name(id)}</span>
                      </span>
                    ))}
                  </td>
                  <td className="ml-notes">{c.notes ?? ''}</td>
                </tr>
              ))}
              {!def.combos?.length && (
                <tr>
                  <td colSpan={3}>No documented combos for this fighter yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
      <button className="back-btn" onClick={onBack}>
        BACK
      </button>
    </div>
  );
}
