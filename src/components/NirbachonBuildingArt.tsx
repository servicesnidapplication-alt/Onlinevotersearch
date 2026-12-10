export function NirbachonBuildingArt() {
  return (
    <svg
      viewBox="0 0 900 460"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
    >
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#092952" />
          <stop offset="55%" stopColor="#1b4372" />
          <stop offset="100%" stopColor="#7295b8" />
        </linearGradient>
        <linearGradient id="concreteLeft" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#7c858e" />
          <stop offset="100%" stopColor="#a7b0b8" />
        </linearGradient>
        <linearGradient id="glassTower" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#35526e" />
          <stop offset="50%" stopColor="#5c7e9b" />
          <stop offset="100%" stopColor="#263f57" />
        </linearGradient>
        <linearGradient id="stoneWing" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#b5bcc2" />
          <stop offset="100%" stopColor="#838c94" />
        </linearGradient>
      </defs>

      {/* Sky & Atmospheric Depth */}
      <rect width="900" height="460" fill="url(#skyGrad)" />

      {/* Main Curved Nirbachon Bhaban Tower (Right Side Architectural Massing) */}
      <g transform="translate(360, 0)">
        {/* Left Concrete Fin */}
        <polygon points="35,28 115,0 135,460 15,460" fill="url(#concreteLeft)" opacity="0.92" />

        {/* Central Curved Glass Atrium */}
        <path
          d="M115,0 L380,40 L370,460 L135,460 Z"
          fill="url(#glassTower)"
          opacity="0.94"
        />

        {/* Curved Glass Curtain-Wall Floor Bands */}
        {[46, 86, 126, 166, 206, 246, 286, 326, 366, 406].map((y, idx) => (
          <g key={y} opacity={0.85}>
            <path
              d={`M122,${y} Q245,${y + 24} 375,${y + 12}`}
              fill="none"
              stroke="#dbe7f0"
              strokeWidth={idx % 2 === 0 ? '4.5' : '3'}
              opacity="0.68"
            />
            <path
              d={`M122,${y + 16} Q245,${y + 40} 375,${y + 28}`}
              fill="none"
              stroke="#1c3247"
              strokeWidth="2"
              opacity="0.55"
            />
          </g>
        ))}

        {/* Vertical Curtain-Wall Mullions */}
        {[155, 195, 238, 282, 325].map((x) => (
          <line
            key={x}
            x1={x}
            y1="14"
            x2={x - 6}
            y2="460"
            stroke="#9eb7cb"
            strokeWidth="2"
            opacity="0.45"
          />
        ))}

        {/* Right Side Angled Concrete/Glass Wing */}
        <polygon points="370,36 540,78 540,460 355,460" fill="url(#stoneWing)" opacity="0.92" />
        {[95, 140, 185, 230, 275, 320, 365, 410].map((y) => (
          <polygon
            key={y}
            points={`388,${y} 528,${y + 22} 528,${y + 42} 388,${y + 20}`}
            fill="#2b455e"
            opacity="0.72"
          />
        ))}

        {/* EC Signage Strip on Upper Right Wing */}
        <g transform="translate(415, 108) rotate(8)">
          <circle cx="14" cy="14" r="13" fill="#e6ecf2" opacity="0.92" />
          <circle cx="14" cy="14" r="9" fill="#0d6e4a" opacity="0.9" />
          <rect x="8" y="8" width="12" height="12" rx="2" fill="#dc2626" opacity="0.9" />
          <rect x="34" y="8" width="76" height="10" rx="2" fill="#23374d" opacity="0.82" />
        </g>

        {/* Sun / Sky Highlight Reflection on Curved Windows */}
        <path
          d="M170,15 Q260,120 220,390 L285,390 Q320,120 245,22 Z"
          fill="#ffffff"
          opacity="0.12"
        />
      </g>

      {/* Left Navy Portal Gradient Scrim (ensures crisp WCAG AA white text readability) */}
      <rect width="900" height="460" fill="url(#heroNavyOverlay)" />
      <defs>
        <linearGradient id="heroNavyOverlay" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#041e42" stopOpacity="0.96" />
          <stop offset="46%" stopColor="#072b59" stopOpacity="0.88" />
          <stop offset="76%" stopColor="#0b3669" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#0b3669" stopOpacity="0.22" />
        </linearGradient>
      </defs>
    </svg>
  );
}
