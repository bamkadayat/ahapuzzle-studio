/** Light bulb on puzzle blocks, drawn after the login mockup. */
export function LoginArt({ className = "" }: { className?: string }) {
  const piece = "M4 7h5a3 3 0 1 1 5 0h5v5a3 3 0 1 1 0 5v4h-5a3 3 0 1 0-5 0H4v-4a3 3 0 1 0 0-5z";
  return (
    <svg viewBox="0 0 400 400" aria-hidden className={className}>
      <g className="stroke-clay" strokeWidth="7" strokeLinecap="round">
        <path d="M200 8v26M130 28l14 22M270 28l-14 22M84 78l24 11M316 78l-24 11M76 146l26-4M324 146l-26-4" />
      </g>
      <path
        d="M172 216c0-24-42-42-42-92a70 70 0 0 1 140 0c0 50-42 68-42 92z"
        className="fill-clay/25 stroke-clay"
        strokeWidth="6"
      />
      <path d={piece} transform="translate(153 76) rotate(8 48 48) scale(4)" className="fill-copper" />
      <rect x="168" y="216" width="64" height="12" rx="6" className="fill-olive/60" />
      <path d="M172 230h56c0 12-12 14-16 22h-24c-4-8-16-10-16-22z" className="fill-forest" />
      <g className="fill-olive/70">
        <path d="M74 250c-34-8-52-30-54-58 32 6 56 26 54 58zM86 250c-2-28 8-46 28-56 8 26-4 46-28 56zM314 250c-2-34 14-54 38-62 8 32-8 54-38 62zM324 258c14-20 32-26 54-22-8 22-28 32-54 22z" />
      </g>
      <path d="M112 264h88v28a13 13 0 1 1 0 26v10h-88z" className="fill-forest" />
      <path d="M200 264h76a12 12 0 0 1 12 12v52h-88v-10a13 13 0 1 0 0-26z" className="fill-clay" />
      <path d="M68 328h74v64H68a12 12 0 0 1-12-12v-40a12 12 0 0 1 12-12z" className="fill-olive" />
      <path d="M142 328h32a13 13 0 1 1 26 0h30v64h-88v-18a13 13 0 1 1 0-26z" className="fill-clay" />
      <path d="M230 328h14a13 13 0 1 0 26 0h62a12 12 0 0 1 12 12v40a12 12 0 0 1-12 12H230z" className="fill-copper" />
      <path d="M244 327a13 13 0 1 0 26 0z" className="fill-clay" />
    </svg>
  );
}
