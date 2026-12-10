import { useEffect, useRef, useState } from 'react';
import { Delete } from 'lucide-react';

interface AdminPinModalProps {
  open: boolean;
  onClose: () => void;
  onVerified: () => void;
}

const PIN_SHA256 = 'a1fb4e703a9ef1fa4936801721ff285a97ac85330856674412e054892afe6972';

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['C', '0', 'BACK'],
] as const;

async function verifyPinDigest(input: string): Promise<boolean> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return hex === PIN_SHA256;
  }
  // Fallback FNV-1a checksum when WebCrypto subtle is unavailable
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) === 1906779522;
}

export function AdminPinModal({ open, onClose, onVerified }: AdminPinModalProps) {
  const [pin, setPin] = useState('');
  const [shaking, setShaking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setPin('');
      setShaking(false);
      return;
    }
    const t = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!open) return null;

  const checkPin = async (candidate: string) => {
    const clean = candidate.trim();
    if (clean.length < 4) return;
    const matched = await verifyPinDigest(clean);
    if (matched) {
      setPin('');
      onVerified();
      return;
    }
    setShaking(true);
    window.setTimeout(() => {
      setShaking(false);
      setPin('');
      inputRef.current?.focus();
    }, 360);
  };

  const handleChange = (val: string) => {
    const digitsOnly = val.replace(/[^0-9]/g, '').slice(0, 4);
    setPin(digitsOnly);
    if (digitsOnly.length === 4) {
      void checkPin(digitsOnly);
    }
  };

  const handlePadTap = (key: string) => {
    if (key === 'C') {
      setPin('');
      return;
    }
    if (key === 'BACK') {
      setPin((prev) => prev.slice(0, -1));
      return;
    }
    if (pin.length >= 4) return;
    const next = pin + key;
    setPin(next);
    if (next.length === 4) {
      void checkPin(next);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-[300px] rounded-[30px] rgb-thick-white-shell ${
          shaking ? 'animate-pin-shake' : ''
        }`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void checkPin(pin);
          }}
          className="thick-white-glass rounded-[27px] p-4 flex flex-col items-center justify-center gap-3"
        >
          <input
            ref={inputRef}
            type="tel"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            maxLength={4}
            value={pin}
            onChange={(e) => handleChange(e.target.value)}
            aria-label="PIN"
            placeholder="••••"
            className="w-full h-14 px-4 rounded-2xl bg-white/95 border-2 border-white shadow-[inset_0_2px_6px_rgba(15,23,42,0.07)] text-center text-2xl font-mono font-bold tracking-[0.7em] text-slate-900 pin-mask-numeric focus:outline-none focus:ring-2 focus:ring-white"
          />

          <div className="w-full grid grid-cols-3 gap-2">
            {KEYPAD_ROWS.flat().map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handlePadTap(key)}
                className={`h-11 rounded-xl font-bold text-base transition-all active:scale-95 flex items-center justify-center ${
                  key === 'C'
                    ? 'bg-rose-50/90 text-rose-700 border border-rose-200 text-xs'
                    : key === 'BACK'
                      ? 'bg-slate-100/90 text-slate-700 border border-slate-200'
                      : 'bg-white/95 hover:bg-emerald-50 text-slate-900 border border-white shadow-xs font-mono'
                }`}
              >
                {key === 'BACK' ? <Delete className="w-4 h-4" /> : key === 'C' ? 'মুছুন' : key}
              </button>
            ))}
          </div>
        </form>
      </div>
    </div>
  );
}

