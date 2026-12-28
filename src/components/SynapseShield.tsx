import React from 'react';

/**
 * Escudo com sinapses — a cara do SYNAPSE Studeis (arte aprovada em
 * 28/12/2026). Desenhado em SVG no aparelho: custo zero, texto exato,
 * nenhum logo de polícia real. Nós = disciplinas/estações conectadas.
 */
export const SynapseShield: React.FC<{ className?: string }> = ({ className = 'h-16 w-16' }) => (
  <svg viewBox="0 0 120 132" className={className} role="img" aria-label="Escudo SYNAPSE com sinapses" fill="none">
    <defs>
      <linearGradient id="sy-shield" x1="0" y1="0" x2="120" y2="132" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#818cf8" />
        <stop offset="0.55" stopColor="#6366f1" />
        <stop offset="1" stopColor="#22d3ee" />
      </linearGradient>
      <radialGradient id="sy-node" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#e0f2fe" />
        <stop offset="0.45" stopColor="#38bdf8" />
        <stop offset="1" stopColor="#2563eb" stopOpacity="0" />
      </radialGradient>
    </defs>
    <path
      d="M60 4 L108 18 V58 C108 92 88 114 60 128 C32 114 12 92 12 58 V18 Z"
      stroke="url(#sy-shield)"
      strokeWidth="3.5"
      fill="rgba(15,23,42,0.55)"
    />
    <path
      d="M60 13 L99 24.5 V57 C99 86 82 105 60 118 C38 105 21 86 21 57 V24.5 Z"
      stroke="url(#sy-shield)"
      strokeWidth="1"
      opacity="0.45"
    />
    {/* conexões sinápticas */}
    <g stroke="#38bdf8" strokeWidth="1.1" opacity="0.75">
      <path d="M38 44 L60 62 L84 40" />
      <path d="M38 44 L46 76 L60 62 L76 80 L84 40" />
      <path d="M46 76 L60 100 L76 80" />
      <path d="M60 62 L60 100" />
      <path d="M38 44 L60 30 L84 40" />
      <path d="M60 30 L60 62" />
    </g>
    {/* páginas de livro na base do escudo */}
    <path d="M30 92 C42 86 52 86 60 92 C68 86 78 86 90 92" stroke="url(#sy-shield)" strokeWidth="2" opacity="0.8" />
    <path d="M32 100 C43 94 52 94 60 100 C68 94 77 94 88 100" stroke="url(#sy-shield)" strokeWidth="1.4" opacity="0.55" />
    {/* nós */}
    {[
      [60, 30, 9], [38, 44, 7], [84, 40, 8], [60, 62, 11],
      [46, 76, 6], [76, 80, 7], [60, 100, 6],
    ].map(([cx, cy, r], i) => (
      <g key={i}>
        <circle cx={cx} cy={cy} r={r} fill="url(#sy-node)" opacity="0.9" className="syn-node" style={{ animationDelay: `${i * 0.35}s` }} />
        <circle cx={cx} cy={cy} r={2.1} fill="#f0f9ff" />
      </g>
    ))}
  </svg>
);
