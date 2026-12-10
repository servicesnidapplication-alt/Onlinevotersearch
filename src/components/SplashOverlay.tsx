import { useEffect, useState } from 'react';
import { safeSplashImageUrl } from '../services/accessService';
import type { SplashImageItem } from '../types/voter';

interface SplashOverlayProps {
  images: SplashImageItem[];
  speedMs: number;
  onComplete: () => void;
}

export function SplashOverlay({ images, speedMs, onComplete }: SplashOverlayProps) {
  const validImages = images.filter((img) => Boolean(safeSplashImageUrl(img.url)));
  const [index, setIndex] = useState(0);
  const stepMs = Math.max(80, Math.min(3000, speedMs || 400));

  useEffect(() => {
    if (validImages.length === 0) {
      onComplete();
      return;
    }

    setIndex(0);
    let current = 0;

    const timer = window.setInterval(() => {
      current += 1;
      if (current >= validImages.length) {
        window.clearInterval(timer);
        window.setTimeout(onComplete, Math.min(320, Math.max(160, Math.round(stepMs * 0.65))));
      } else {
        setIndex(current);
      }
    }, stepMs);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validImages.length, stepMs]);

  if (validImages.length === 0) return null;

  const active = validImages[Math.min(index, validImages.length - 1)];
  const activeUrl = safeSplashImageUrl(active.url);

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950 flex items-center justify-center select-none overflow-hidden">
      {/* Full-Screen Animated Image Slide (Mandatory sequential view of all pictures) */}
      <div className="absolute inset-0 z-0 overflow-hidden bg-slate-950">
        <img
          key={`${active.id}-${index}`}
          src={activeUrl}
          alt={`Splash Frame ${index + 1}`}
          className="w-full h-full object-cover animate-splash-frame"
        />
      </div>
    </div>
  );
}
