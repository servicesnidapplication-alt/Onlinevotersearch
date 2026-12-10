interface ElectionEmblemProps {
  onTap: () => void;
  tapProgress: number;
}

export function ElectionEmblem({ onTap, tapProgress }: ElectionEmblemProps) {
  return (
    <div className="flex flex-col items-center justify-center pt-2 pb-1">
      <button
        type="button"
        onClick={onTap}
        aria-label="Election Commission Emblem"
        title="NID-API Voter Search"
        className="w-24 h-24 rounded-full bg-white border border-slate-100 shadow-[0_8px_28px_rgba(15,23,42,0.09)] flex items-center justify-center transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
      >
        <svg viewBox="0 0 120 120" className="w-20 h-20" aria-hidden="true">
          {/* Outer green laurel wreath */}
          <g fill="none" stroke="#0B7A4B" strokeWidth="3.2" strokeLinecap="round">
            <path d="M 32 90 C 16 74, 15 44, 34 25" />
            <path d="M 88 90 C 104 74, 105 44, 86 25" />
          </g>
          {/* Wreath leaves left */}
          <g fill="#0B7A4B">
            <ellipse cx="23" cy="70" rx="5.5" ry="2.6" transform="rotate(-35 23 70)" />
            <ellipse cx="20" cy="56" rx="5.5" ry="2.6" transform="rotate(-15 20 56)" />
            <ellipse cx="23" cy="42" rx="5.5" ry="2.6" transform="rotate(15 23 42)" />
            <ellipse cx="30" cy="30" rx="5.5" ry="2.6" transform="rotate(35 30 30)" />
            <ellipse cx="30" cy="82" rx="5.5" ry="2.6" transform="rotate(-50 30 82)" />
            {/* Wreath leaves right */}
            <ellipse cx="97" cy="70" rx="5.5" ry="2.6" transform="rotate(35 97 70)" />
            <ellipse cx="100" cy="56" rx="5.5" ry="2.6" transform="rotate(15 100 56)" />
            <ellipse cx="97" cy="42" rx="5.5" ry="2.6" transform="rotate(-15 97 42)" />
            <ellipse cx="90" cy="30" rx="5.5" ry="2.6" transform="rotate(-35 90 30)" />
            <ellipse cx="90" cy="82" rx="5.5" ry="2.6" transform="rotate(50 90 82)" />
          </g>

          {/* Top tiny crescent / badge */}
          <circle cx="60" cy="18" r="4" fill="#0B7A4B" />

          {/* Red 3D Ballot Box */}
          <polygon points="39,40 62,33 83,40 60,47" fill="#EF4444" stroke="#991B1B" strokeWidth="1.2" />
          <polygon points="39,40 60,47 60,79 39,71" fill="#DC2626" stroke="#991B1B" strokeWidth="1.2" />
          <polygon points="60,47 83,40 83,71 60,79" fill="#B91C1C" stroke="#991B1B" strokeWidth="1.2" />

          {/* Ballot slot */}
          <line x1="53" y1="39" x2="68" y2="41" stroke="#450A0A" strokeWidth="2.4" strokeLinecap="round" />

          {/* Bengali letters নি & ক on box faces */}
          <text
            x="49"
            y="65"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="12"
            fontWeight="700"
            fontFamily="Noto Sans Bengali, sans-serif"
          >
            নি
          </text>
          <text
            x="71"
            y="65"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="12"
            fontWeight="700"
            fontFamily="Noto Sans Bengali, sans-serif"
          >
            ক
          </text>

          {/* Green Ribbon Banner: বাংলাদেশ */}
          <path d="M 28 84 Q 60 95 92 84 L 96 96 Q 60 106 24 96 Z" fill="#0B7A4B" />
          <text
            x="60"
            y="97"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="9.5"
            fontWeight="700"
            fontFamily="Noto Sans Bengali, sans-serif"
          >
            বাংলাদেশ
          </text>
        </svg>
      </button>
      {tapProgress > 1 && tapProgress < 5 && (
        <span className="mt-1.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
          Admin Console ({tapProgress}/5)
        </span>
      )}
    </div>
  );
}
