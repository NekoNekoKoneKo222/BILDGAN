import React from "react";
const glyphs = {
  ghost: "M3 21V11a9 9 0 0118 0v10l-4-3-5 3-5-3z M9 9v3m6-3v3",
  book: "M12 6Q6 2 2 5v15q5-3 10 0 5-3 10 0V5q-5-3-10 1v14",
  gear: "M9 2h6l1 3 3 .5 3 5-2 2.5 1 3-4 4-3-1-2 3-5-2v-3l-4-1-1-6 3-2V5z M16 12a4 4 0 11-8 0 4 4 0 018 0",
  star: "M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z",
  play: "M5 2l16 10L5 22Z",
  fire: "M12 2v5m0 10v5M2 12h5m10 0h5M20 12a8 8 0 11-16 0 8 8 0 0116 0M11 12h2",
  move: "M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3",
  in: "M4 21h16v-7M12 2v14M6 10l6 6 6-6M4 17v-3",
  out: "M4 15v6h16v-6M12 16V2M6 8l6-6 6 6",
  skill: "M14 1L4 13h7l-1 10 10-13h-7Z",
  ult: "M3 16L1 6l6 5 5-9 5 9 6-5-2 10zM5 21h14",
  dodge: "M3 4l8 8-8 8M12 4l8 8-8 8",
  zone: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M12 7l5 5-5 5-5-5z",
  chest: "M2 20V8l4-4h12l4 4v12zM2 11h20M10 11v4h4v-4",
  soul: "M12 2C1 13 4 21 12 21s11-9 0-19M9 13v1m6-1v1",
  eye: "M1 12Q12-4 23 12 12 28 1 12M16 12a4 4 0 11-8 0 4 4 0 018 0",
  ticket: "M2 4h20v6a2 2 0 000 4v6H2v-6a2 2 0 000-4z M9 4v3m0 4v2m0 4v3",
};
export function Glyph({ name }: { name: string }) {
  return (
    <svg
      aria-hidden
      className="glyph"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={glyphs[name as keyof typeof glyphs]} />
    </svg>
  );
}
