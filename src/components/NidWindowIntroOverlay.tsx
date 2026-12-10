import { useEffect, useRef } from 'react';
import { EC_LOGO_PATH } from '../config/constants';

interface NidWindowIntroOverlayProps {
  title: string;
  subtitle: string;
  onComplete: () => void;
}

export function NidWindowIntroOverlay({
  title,
  subtitle,
  onComplete,
}: NidWindowIntroOverlayProps) {
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const timer = window.setTimeout(() => onCompleteRef.current(), 2400);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      data-testid="nid-intro-overlay"
      onClick={onComplete}
      role="status"
      aria-label={title}
      className="nid-intro-keep nid-intro-overlay fixed inset-0 z-[110] bg-gradient-to-br from-[#031936] via-[#062E61] to-[#0A4D58] flex flex-col items-center justify-center overflow-hidden select-none cursor-pointer"
    >
      {/* Subtle Ambient Portal Grid */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 48%, rgba(56, 189, 248, 0.35), transparent 55%)',
        }}
      />

      {/* Centerpiece: Windows-Open 4-Pane Expanding Frame Around the NID Logo */}
      <div className="relative w-72 h-72 flex items-center justify-center">
        {/* Expanding Geometric Portal Ring */}
        <div
          aria-hidden="true"
          className="nid-win-ring-outer absolute inset-3 rounded-full border-2 border-dashed border-sky-300/60"
        />

        {/* 4 Windows-Style Glass Panes Expanding Outward Around the Logo */}
        <div
          aria-hidden="true"
          className="absolute inset-8 grid grid-cols-2 grid-rows-2 gap-3 pointer-events-none"
        >
          <div className="nid-win-pane-tl rounded-tl-3xl rounded-tr-md rounded-bl-md rounded-br-sm border-2 border-sky-200/80 bg-gradient-to-br from-sky-300/30 to-white/10 shadow-[0_0_24px_rgba(56,189,248,0.35)]" />
          <div className="nid-win-pane-tr rounded-tr-3xl rounded-tl-md rounded-br-md rounded-bl-sm border-2 border-emerald-200/80 bg-gradient-to-bl from-emerald-300/30 to-white/10 shadow-[0_0_24px_rgba(16,185,129,0.35)]" />
          <div className="nid-win-pane-bl rounded-bl-3xl rounded-tl-md rounded-br-md rounded-tr-sm border-2 border-emerald-200/80 bg-gradient-to-tr from-emerald-300/30 to-white/10 shadow-[0_0_24px_rgba(16,185,129,0.35)]" />
          <div className="nid-win-pane-br rounded-br-3xl rounded-tr-md rounded-bl-md rounded-tl-sm border-2 border-sky-200/80 bg-gradient-to-tl from-sky-300/30 to-white/10 shadow-[0_0_24px_rgba(56,189,248,0.35)]" />
        </div>

        {/* Center NID / Bangladesh Election Commission Emblem */}
        <div className="nid-logo-emerge relative z-10 w-28 h-28 rounded-full bg-white p-2 shadow-[0_12px_48px_rgba(0,0,0,0.45)] ring-4 ring-white/40 flex items-center justify-center">
          <img
            src={EC_LOGO_PATH}
            alt="বাংলাদেশ নির্বাচন কমিশন লোগো"
            className="w-full h-full object-contain rounded-full"
          />
        </div>
      </div>

      {/* Portal Title Under Opening Logo */}
      <div className="nid-logo-emerge relative z-10 text-center space-y-1.5 mt-2 px-6">
        <h1 className="text-2xl font-extrabold text-white tracking-tight">{title}</h1>
        <p className="text-sm font-medium text-sky-100/85">{subtitle}</p>
      </div>
    </div>
  );
}
