import { RefreshCw } from 'lucide-react';

interface CaptchaCanvasProps {
  code: string;
  onRefresh: () => void;
}

export function CaptchaCanvas({ code, onRefresh }: CaptchaCanvasProps) {
  const chars = code.split('');

  return (
    <div className="flex items-center gap-2">
      <div
        className="flex-1 h-11 rounded bg-[#EBEBEB] border border-slate-300/80 overflow-hidden flex items-center justify-center select-none"
        aria-label="Security Captcha Image"
      >
        <svg viewBox="0 0 240 44" className="w-full h-full">
          {/* Subtle Diagonal Hatch Texture (matching screenshot captcha background) */}
          <defs>
            <pattern
              id="captchaHatch"
              width="8"
              height="8"
              patternTransform="rotate(35 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="8" stroke="#c8c8c8" strokeWidth="1.2" />
            </pattern>
          </defs>
          <rect width="240" height="44" fill="#ececec" />
          <rect width="240" height="44" fill="url(#captchaHatch)" opacity="0.65" />

          {/* Light Wave Interference Lines */}
          <path
            d="M0,18 Q60,6 120,24 T240,16"
            fill="none"
            stroke="#94a3b8"
            strokeWidth="1.2"
            opacity="0.7"
          />
          <path
            d="M0,30 Q75,38 145,14 T240,28"
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="1.4"
            opacity="0.8"
          />

          {/* Distorted Character Glyphs */}
          {chars.map((ch, idx) => {
            const x = 42 + idx * 30;
            const y = 29 + ((idx % 2 === 0 ? -1 : 1) * ((idx * 3) % 4));
            const rot = (idx % 2 === 0 ? -1 : 1) * (5 + (idx % 3) * 4);
            return (
              <text
                key={`${ch}-${idx}`}
                x={x}
                y={y}
                textAnchor="middle"
                transform={`rotate(${rot} ${x} ${y})`}
                fill="#475569"
                fontSize="22"
                fontWeight="700"
                fontFamily="JetBrains Mono, Georgia, serif"
                letterSpacing="1"
              >
                {ch}
              </text>
            );
          })}
        </svg>
      </div>

      <button
        type="button"
        onClick={onRefresh}
        aria-label="ক্যাপচা রিফ্রেশ করুন"
        title="নতুন কোড নিন"
        className="w-10 h-11 rounded bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center shrink-0 transition-colors"
      >
        <RefreshCw className="w-4 h-4" />
      </button>
    </div>
  );
}
