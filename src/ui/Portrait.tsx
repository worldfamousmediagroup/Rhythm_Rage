import { personalArt } from '../personal/personalPack';
import { ROSTER, rosterArt } from '../data/fighters';

/**
 * Stylised character portraits drawn in SVG. Original artwork for original
 * characters; locked/unbuilt fighters show an anonymous silhouette.
 */
export function Portrait({ id, locked = false, flip = false }: { id: string; locked?: boolean; flip?: boolean }) {
  const pp = personalArt(id);
  if (pp && !locked) return <img className="portrait personal" src={pp.portrait} alt="" draggable={false} style={flip ? { transform: 'scaleX(-1)' } : undefined} />;
  const entry0 = ROSTER.find((r) => r.id === id);
  const art = entry0?.creator && locked ? undefined : rosterArt(id);
  if (art) {
    return (
      <span className={`portrait-wrap ${locked ? 'locked' : ''}`}>
        <img className="portrait" src={art.portrait} alt="" draggable={false} style={flip ? { transform: 'scaleX(-1)' } : undefined} />
        {locked && <span className="soon">COMING SOON</span>}
        {!locked && entry0?.standIn && <span className="soon stand-in">STAND-IN</span>}
      </span>
    );
  }
  const entry = ROSTER.find((r) => r.id === id);
  const t = flip ? 'translate(200,0) scale(-1,1)' : undefined;
  return (
    <svg className="portrait" viewBox="0 0 200 240" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id={`bg-${id}`} cx="0.5" cy="0.35" r="0.8">
          <stop offset="0" stopColor={id === 'empress' ? '#5a0d1c' : id === 'phantom' ? '#2b2440' : '#1c1d24'} />
          <stop offset="1" stopColor="#08090D" />
        </radialGradient>
      </defs>
      <rect width="200" height="240" fill={`url(#bg-${id})`} />
      <g transform={t}>{locked ? <Silhouette /> : id === 'phantom' ? <Phantom /> : id === 'empress' ? <Empress /> : <Silhouette />}</g>
      {locked && (
        <text x="100" y="225" textAnchor="middle" fill="#C5C8D0" fontSize="16" letterSpacing="3" fontFamily="Arial" fontWeight="700">
          {entry?.creator ? 'LEGENDARY' : entry?.secret ? 'SECRET BOSS' : entry ? 'COMING SOON' : 'LOCKED'}
        </text>
      )}
    </svg>
  );
}

function Silhouette() {
  return (
    <g fill="#101116" stroke="#2c2e36" strokeWidth="2">
      <path d="M40 240 C40 180 70 165 100 165 C130 165 160 180 160 240 Z" />
      <ellipse cx="100" cy="110" rx="38" ry="46" />
      <text x="100" y="125" textAnchor="middle" fill="#3a3d47" stroke="none" fontSize="48" fontFamily="Impact, Arial Black">?</text>
    </g>
  );
}

function Phantom() {
  return (
    <g>
      <path d="M30 240 C35 185 65 168 100 168 C135 168 165 185 170 240 Z" fill="#111218" />
      <path d="M88 168 L100 205 L112 168 Z" fill="#C8102E" />
      <path d="M70 172 L100 240 L60 240 Z" fill="#1d1e27" />
      <path d="M130 172 L100 240 L140 240 Z" fill="#1d1e27" />
      <rect x="88" y="145" width="24" height="26" fill="#7a4e33" />
      <ellipse cx="100" cy="118" rx="33" ry="40" fill="#8a5a3c" />
      <ellipse cx="88" cy="118" rx="5" ry="3" fill="#120b08" />
      <ellipse cx="112" cy="118" rx="5" ry="3" fill="#120b08" />
      <path d="M80 109 L94 111" stroke="#140e0b" strokeWidth="3" />
      <path d="M106 111 L120 109" stroke="#140e0b" strokeWidth="3" />
      <path d="M100 120 L96 134 L104 134" fill="none" stroke="#5d3a26" strokeWidth="2" />
      <path d="M90 142 Q100 146 110 142" stroke="#3a2016" strokeWidth="3" fill="none" />
      <rect x="95" y="147" width="10" height="9" fill="#141010" />
      {/* close-cropped hair, trimmed beard (no hat) */}
      <path d="M67 112 C64 80 80 70 100 70 C120 70 136 80 133 112 C128 96 118 88 100 88 C82 88 72 96 67 112 Z" fill="#141010" />
      <path d="M70 124 C72 150 88 160 100 160 C112 160 128 150 130 124 C126 140 116 150 100 150 C84 150 74 140 70 124 Z" fill="#141010" opacity="0.85" />
      <circle cx="100" cy="178" r="3" fill="#C5C8D0" />
      <path d="M75 175 Q100 192 125 175" stroke="#C5C8D0" strokeWidth="2" fill="none" />
    </g>
  );
}

function Empress() {
  return (
    <g>
      <ellipse cx="100" cy="120" rx="58" ry="64" fill="#1a0f0a" />
      <path d="M28 240 C34 188 66 170 100 170 C134 170 166 188 172 240 Z" fill="#C8102E" />
      <path d="M40 196 C50 180 70 175 80 178 L74 240 L32 240 Z" fill="#2a0c12" />
      <path d="M160 196 C150 180 130 175 120 178 L126 240 L168 240 Z" fill="#2a0c12" />
      <circle cx="58" cy="186" r="12" fill="#D4AF37" />
      <circle cx="142" cy="186" r="12" fill="#D4AF37" />
      <rect x="90" y="146" width="20" height="26" fill="#5e3a29" />
      <ellipse cx="100" cy="120" rx="30" ry="38" fill="#6b4430" />
      <ellipse cx="88" cy="118" rx="5" ry="3.2" fill="#100906" />
      <ellipse cx="112" cy="118" rx="5" ry="3.2" fill="#100906" />
      <path d="M80 108 Q87 104 94 109" stroke="#1a0f0a" strokeWidth="2.5" fill="none" />
      <path d="M106 109 Q113 104 120 108" stroke="#1a0f0a" strokeWidth="2.5" fill="none" />
      <path d="M100 120 L97 132 L103 132" fill="none" stroke="#4e2f20" strokeWidth="2" />
      <path d="M91 141 Q100 147 109 141 Q100 143 91 141" fill="#8a1c2a" stroke="#8a1c2a" strokeWidth="2" />
      <path d="M64 88 Q100 76 136 88" stroke="#D4AF37" strokeWidth="5" fill="none" />
      <ellipse cx="100" cy="80" rx="4" ry="6" fill="#D4AF37" />
      <circle cx="100" cy="72" r="4" fill="#FF3030" />
      <circle cx="70" cy="132" r="4" fill="none" stroke="#D4AF37" strokeWidth="2" />
      <circle cx="130" cy="132" r="4" fill="none" stroke="#D4AF37" strokeWidth="2" />
    </g>
  );
}
