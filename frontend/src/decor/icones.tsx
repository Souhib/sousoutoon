const TRACES = {
  pause: "M8 5v14M16 5v14",
  lire: "M7 4.5v15L19 12z",
  debut: "M5 4.5v15M19 5.5v13L9 12z",
  ampoule: "M12 2.5v4M9.5 6.5h5l.5 4H9zM9.3 10.5c-.3 2-2.3 3-2.3 6a5 5 0 0 0 10 0c0-3-2-4-2.3-6",
  suite: "M2.5 5.5c6 2.5 13 2.5 19 0M5 6.6v11l6-.2V7.4M14 7.3v8l5.5.4V6.3",
  langue: "M4 5h16v11h-8l-4.5 4v-4H4zM7.5 9.5h5M7.5 12.5h9M15 9.5h1.5",
  son: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9.2a4 4 0 0 1 0 5.6M18 6.5a8 8 0 0 1 0 11",
  muet: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5",
  plein: "M4 9V4.5h5M20 9V4.5h-5M4 15v4.5h5M20 15v4.5h-5",
  petit: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
  immeuble: "M4.5 21V4.5h15V21M2.5 21h19M8 8.5h3v3H8zM13.5 8.5h3v3h-3zM8 15h3v3H8zM13.5 21v-6h3v6",
  reglages: "M5 4v6M5 14v6M12 4v2M12 10v10M19 4v9M19 17v3M3 12h4M10 8h4M17 15h4",
  fermer: "M6 6l12 12M18 6L6 18",
  coche: "M5 12.5l4.5 4.5L19 7.5",
  fleche: "M9 5l7 7-7 7",
} as const;

export type NomIcone = keyof typeof TRACES;

export function Icone({ nom }: { nom: NomIcone }) {
  return (
    <svg className="icone" viewBox="0 0 24 24" aria-hidden="true">
      <path d={TRACES[nom]} />
    </svg>
  );
}
