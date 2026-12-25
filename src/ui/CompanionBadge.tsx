import type { CompanionProfile } from '../combat/types';

/** A fighter's companion in profiles: picture, role and (optionally) its secret achievement. */
export function CompanionBadge({ c, achieved }: { c: CompanionProfile; achieved?: boolean }) {
  const base = import.meta.env.BASE_URL;
  return (
    <div className="companion-badge" data-testid="companion-badge">
      <img src={base + c.sprites.stand} alt={c.name} />
      <div>
        <b>{c.role.toUpperCase()}</b> {c.name}
        {c.title && <span className="companion-title"> · {c.title.toUpperCase()}</span>}
        <div className="companion-sub">
          {c.support === 'ultimate' ? 'Ultimate energy support: Super + Special with a full meter' : 'Companion assist: Down + Special + Throw'}
        </div>
        {c.achievement && achieved !== undefined && (
          <div className="companion-sub">Secret achievement: {achieved ? c.achievement.name : '???'}</div>
        )}
      </div>
    </div>
  );
}
