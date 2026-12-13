/** Original metallic RHYTHM & BATTLE logo, drawn in SVG (no external art). No subtitle by design. */
export function Logo({ size = 1 }: { size?: number; tagline?: boolean }) {
  return (
    <div className="logo" style={{ transform: `scale(${size})` }} aria-label="Rhythm and Battle">
      <svg viewBox="0 0 900 290" width="900" height="290" role="img">
        <defs>
          <linearGradient id="silver" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.35" stopColor="#C5C8D0" />
            <stop offset="0.5" stopColor="#6c707a" />
            <stop offset="0.55" stopColor="#d9dbe0" />
            <stop offset="1" stopColor="#8d9098" />
          </linearGradient>
          <linearGradient id="crimson" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff6a6a" />
            <stop offset="0.4" stopColor="#FF3030" />
            <stop offset="0.55" stopColor="#8a0a1e" />
            <stop offset="0.6" stopColor="#C8102E" />
            <stop offset="1" stopColor="#5c0614" />
          </linearGradient>
          <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#8a6d1d" />
            <stop offset="0.5" stopColor="#f3dc8a" />
            <stop offset="1" stopColor="#8a6d1d" />
          </linearGradient>
          <filter id="glowRed" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g fontFamily="Impact, 'Arial Black', 'Franklin Gothic Heavy', sans-serif" fontStyle="italic" textAnchor="middle">
          <text x="450" y="128" fontSize="132" fill="url(#silver)" stroke="#2b2d33" strokeWidth="3" letterSpacing="6">RHYTHM</text>
          <text x="450" y="128" fontSize="132" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1" letterSpacing="6">RHYTHM</text>
          <text x="236" y="218" fontSize="84" fill="url(#gold)" stroke="#2b1f05" strokeWidth="2">&amp;</text>
          <text x="520" y="250" fontSize="138" fill="url(#crimson)" stroke="#2a0008" strokeWidth="3" letterSpacing="6" filter="url(#glowRed)">BATTLE</text>
        </g>
      </svg>
    </div>
  );
}
