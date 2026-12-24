/** Les motifs partagés par toutes les cordes et toutes les ampoules de la page. */
export function Definitions() {
  return (
    <svg className="definitions" width="0" height="0" aria-hidden="true">
      <defs>
        <pattern id="torsade" width="7" height="14" patternUnits="userSpaceOnUse">
          <path
            d="M-3 14L4 0M4 14L11 0"
            stroke="#4a3520"
            strokeOpacity=".5"
            strokeWidth="1.7"
            fill="none"
          />
        </pattern>
        <radialGradient id="halo">
          <stop offset="0" stopColor="#ffc56b" stopOpacity=".55" />
          <stop offset=".45" stopColor="#ffb04a" stopOpacity=".17" />
          <stop offset="1" stopColor="#ffb04a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="verre" cx=".45" cy=".5" r=".62">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset=".42" stopColor="#ffe6b4" />
          <stop offset="1" stopColor="#f3a445" />
        </radialGradient>
      </defs>
    </svg>
  );
}

export function Ampoule() {
  return (
    <svg className="ampoule" viewBox="0 0 48 70" aria-hidden="true">
      <circle cx="24" cy="36" r="34" fill="url(#halo)" />
      <path d="M24 0v11" stroke="#1d1815" strokeWidth="2.6" />
      <path d="M19.4 9.5h9.2l1 9.5H18.4z" fill="#241c18" />
      <path d="M18.6 13h10.8M18.4 16.2h11.2" stroke="#4d3f36" strokeWidth="1" />
      <path
        d="M19 19h10c.4 4 5.5 7.2 5.5 14a10.5 10.5 0 0 1-21 0c0-6.8 5.1-10 5.5-14z"
        fill="url(#verre)"
      />
    </svg>
  );
}
