/** Original metallic RHYTHM & RAGE logo, drawn in SVG (no external art). */
export function Logo({ size = 1, tagline = false }: { size?: number; tagline?: boolean }) {
  return (
    <div className="logo" style={{ transform: `scale(${size})` }} aria-label="Rhythm and Rage: R&B Legends">
      <svg viewBox="0 0 900 330" width="900" height="330" role="img">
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
          <text x="500" y="250" fontSize="150" fill="url(#crimson)" stroke="#2a0008" strokeWidth="3" letterSpacing="8" filter="url(#glowRed)">RAGE</text>
          <rect x="190" y="268" width="520" height="3" fill="url(#gold)" />
          <text x="450" y="312" fontSize="38" fill="#F5F5F7" letterSpacing="18" fontStyle="normal" fontFamily="'Arial Narrow', Arial, sans-serif" fontWeight="700">R&amp;B LEGENDS</text>
        </g>
      </svg>
      {tagline && <div className="tagline">THE STAGE IS NOW A BATTLEGROUND</div>}
    </div>
  );
}
