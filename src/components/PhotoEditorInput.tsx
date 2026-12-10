import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, RefreshCw } from 'lucide-react';
import { safeAvatarUrl } from '../services/accessService';
import { formatBytes } from '../utils/bengali';
import { base64ByteLength } from '../utils/imageCompress';

interface PhotoEditorInputProps {
  value: string;
  onChange: (compressedDataUrl: string) => void;
}

const TARGET_MAX_BYTES = 42 * 1024; // Auto-reduce down to <= 42 KB automatically
const OUTPUT_DIM = 280;
const FRAME_SIZE = 164;

export function PhotoEditorInput({ value, onChange }: PhotoEditorInputProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const commitTimerRef = useRef<number | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [imgRatio, setImgRatio] = useState<number>(1);
  const [originalBytes, setOriginalBytes] = useState<number | null>(null);
  const [compressedBytes, setCompressedBytes] = useState<number | null>(() =>
    value ? base64ByteLength(value) : null,
  );
  const [scale, setScale] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Gesture refs
  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    basePanX: number;
    basePanY: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    basePanX: 0,
    basePanY: 0,
    moved: false,
  });

  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startScale: number;
  }>({
    active: false,
    startDist: 0,
    startScale: 1,
  });

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      if (commitTimerRef.current) window.clearTimeout(commitTimerRef.current);
    };
  }, []);

  const clampPan = useCallback((nx: number, ny: number, curScale: number, ratio: number) => {
    // Base cover dimensions in preview box (FRAME_SIZE x FRAME_SIZE)
    const baseW = ratio >= 1 ? FRAME_SIZE * ratio : FRAME_SIZE;
    const baseH = ratio >= 1 ? FRAME_SIZE : FRAME_SIZE / ratio;
    const maxX = Math.max(0, (baseW * curScale - FRAME_SIZE) / 2);
    const maxY = Math.max(0, (baseH * curScale - FRAME_SIZE) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, nx)),
      y: Math.min(maxY, Math.max(-maxY, ny)),
    };
  }, []);

  const compressFromGesture = useCallback(
    (img: HTMLImageElement, curScale: number, curPan: { x: number; y: number }) => {
      const natW = img.naturalWidth;
      const natH = img.naturalHeight;
      const ratio = natW / Math.max(1, natH);
      const baseW = ratio >= 1 ? FRAME_SIZE * ratio : FRAME_SIZE;
      const baseH = ratio >= 1 ? FRAME_SIZE : FRAME_SIZE / ratio;
      const renderedW = baseW * curScale;
      const renderedH = baseH * curScale;

      // Map the center square FRAME_SIZE x FRAME_SIZE back to natural image pixels
      const imgLeftInFrame = FRAME_SIZE / 2 - renderedW / 2 + curPan.x;
      const imgTopInFrame = FRAME_SIZE / 2 - renderedH / 2 + curPan.y;

      const scaleToNaturalX = natW / renderedW;
      const scaleToNaturalY = natH / renderedH;

      const sx = Math.max(0, -imgLeftInFrame * scaleToNaturalX);
      const sy = Math.max(0, -imgTopInFrame * scaleToNaturalY);
      const sWidth = Math.min(natW - sx, FRAME_SIZE * scaleToNaturalX);
      const sHeight = Math.min(natH - sy, FRAME_SIZE * scaleToNaturalY);

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      let dim = OUTPUT_DIM;
      let quality = 0.85;
      let best = '';

      for (let step = 0; step < 10; step++) {
        canvas.width = dim;
        canvas.height = dim;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, dim, dim);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, dim, dim);
        best = canvas.toDataURL('image/jpeg', quality);
        if (base64ByteLength(best) <= TARGET_MAX_BYTES) break;
        if (quality > 0.34) {
          quality -= 0.1;
        } else {
          dim = Math.max(140, Math.round(dim * 0.82));
          quality = 0.62;
        }
      }

      const validated = safeAvatarUrl(best);
      if (validated) {
        setCompressedBytes(base64ByteLength(validated));
        onChange(validated);
      }
    },
    [onChange],
  );

  const scheduleCommit = useCallback(
    (curScale: number, curPan: { x: number; y: number }) => {
      if (!loadedImageRef.current) return;
      if (commitTimerRef.current) window.clearTimeout(commitTimerRef.current);
      const img = loadedImageRef.current;
      commitTimerRef.current = window.setTimeout(() => {
        compressFromGesture(img, curScale, curPan);
      }, 65);
    },
    [compressFromGesture],
  );

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('অনুগ্রহ করে একটি বৈধ ছবি নির্বাচন করুন।');
      return;
    }

    setError(null);
    setProcessing(true);
    setOriginalBytes(file.size);

    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const objUrl = URL.createObjectURL(file);
    objectUrlRef.current = objUrl;

    const img = new Image();
    img.onload = () => {
      loadedImageRef.current = img;
      const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
      setImgRatio(ratio);
      setPreviewUrl(objUrl);
      setScale(1.05);
      setPan({ x: 0, y: 0 });
      compressFromGesture(img, 1.05, { x: 0, y: 0 });
      setProcessing(false);
    };
    img.onerror = () => {
      setError('ছবিটি পড়া যায়নি। অন্য ছবি নির্বাচন করুন।');
      setProcessing(false);
    };
    img.src = objUrl;
    e.target.value = '';
  };

  // Single-finger / Mouse Drag
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!previewUrl) return;
    if (pinchRef.current.active) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      basePanX: pan.x,
      basePanY: pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId || pinchRef.current.active) {
      return;
    }
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragRef.current.moved = true;
    }
    const clamped = clampPan(dragRef.current.basePanX + dx, dragRef.current.basePanY + dy, scale, imgRatio);
    setPan(clamped);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.pointerId === e.pointerId) {
      const wasMoved = dragRef.current.moved;
      dragRef.current.active = false;
      dragRef.current.pointerId = null;
      if (wasMoved) {
        scheduleCommit(scale, pan);
      }
    }
  };

  // Two-finger Pinch-to-Zoom
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      dragRef.current.active = false;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = {
        active: true,
        startDist: Math.hypot(dx, dy) || 1,
        startScale: scale,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchRef.current.active) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy) || 1;
      const nextScale = Math.min(3, Math.max(1, pinchRef.current.startScale * (dist / pinchRef.current.startDist)));
      const clamped = clampPan(pan.x, pan.y, nextScale, imgRatio);
      setScale(nextScale);
      setPan(clamped);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pinchRef.current.active && e.touches.length < 2) {
      pinchRef.current.active = false;
      scheduleCommit(scale, pan);
    }
  };

  // Mouse Wheel Zoom (Desktop convenience, no buttons needed)
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!previewUrl) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    const nextScale = Math.min(3, Math.max(1, scale + delta));
    const clamped = clampPan(pan.x, pan.y, nextScale, imgRatio);
    setScale(nextScale);
    setPan(clamped);
    scheduleCommit(nextScale, clamped);
  };

  const displayFallback = safeAvatarUrl(value);
  const baseW = imgRatio >= 1 ? FRAME_SIZE * imgRatio : FRAME_SIZE;
  const baseH = imgRatio >= 1 ? FRAME_SIZE : FRAME_SIZE / imgRatio;

  return (
    <div className="rounded-2xl border border-slate-200 bg-[#F4F8F7] p-3.5 flex flex-col items-center text-center space-y-2.5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFilePick}
        className="hidden"
      />

      <div className="w-full flex items-center justify-between gap-2 text-xs">
        <span className="font-bold text-slate-800 flex items-center gap-1.5">
          <Camera className="w-4 h-4 text-emerald-700 shrink-0" />
          আপনার ছবি সেট করুন
        </span>
        {compressedBytes !== null && displayFallback && (
          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold tabular-nums">
            {originalBytes ? `${formatBytes(originalBytes)} → ` : ''}
            {formatBytes(compressedBytes)}
          </span>
        )}
      </div>

      {/* Direct Hand-Draggable & Pinchable Photo Frame (No Extra Buttons) */}
      <div
        onClick={() => {
          if (!previewUrl && !processing) {
            fileInputRef.current?.click();
          }
        }}
        onDoubleClick={() => {
          if (previewUrl) fileInputRef.current?.click();
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onWheel={handleWheel}
        style={{ width: FRAME_SIZE, height: FRAME_SIZE }}
        className={`relative rounded-full border-3 ${
          previewUrl ? 'border-emerald-600 cursor-grab active:cursor-grabbing' : 'border-dashed border-emerald-500/60 cursor-pointer hover:border-emerald-600'
        } bg-white shadow-inner overflow-hidden touch-none select-none flex items-center justify-center`}
      >
        {processing ? (
          <RefreshCw className="w-7 h-7 text-emerald-700 animate-spin" />
        ) : previewUrl ? (
          <img
            src={previewUrl}
            alt="Applicant Preview"
            draggable={false}
            style={{
              width: baseW * scale,
              height: baseH * scale,
              maxWidth: 'none',
              maxHeight: 'none',
              transform: `translate(${pan.x}px, ${pan.y}px)`,
            }}
            className="pointer-events-none select-none object-cover"
          />
        ) : displayFallback ? (
          <img
            src={displayFallback}
            alt="Applicant Preview"
            className="w-full h-full object-cover pointer-events-none"
          />
        ) : (
          <div className="px-4 space-y-1.5">
            <ImagePlus className="w-8 h-8 text-emerald-700 mx-auto" />
            <span className="block text-[11px] font-bold text-slate-600 leading-tight">
              ছবি নির্বাচন করতে ট্যাপ করুন
            </span>
          </div>
        )}

        {/* Subtle corner icon inside frame to pick another photo */}
        {previewUrl && (
          <span
            role="button"
            tabIndex={0}
            aria-label="ছবি পরিবর্তন করুন"
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                fileInputRef.current?.click();
              }
            }}
            className="absolute bottom-2 right-3 w-8 h-8 rounded-full bg-slate-900/75 text-white flex items-center justify-center shadow-md cursor-pointer hover:bg-slate-900"
          >
            <Camera className="w-4 h-4" />
          </span>
        )}
      </div>

      <p className="text-[11px] text-slate-500 leading-snug">
        {previewUrl
          ? 'আঙুল দিয়ে টেনে ছবিটি ফ্রেমে সেট করুন (দুই আঙুলে জুম / ডাবল-ট্যাপে ছবি বদলান) · সাইজ অটো-কম্প্রেস হবে'
          : 'যেকোনো সাইজের ছবি আপলোড করলে অটোমেটিক ছোট হয়ে সেভ হবে'}
      </p>

      {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
    </div>
  );
}
