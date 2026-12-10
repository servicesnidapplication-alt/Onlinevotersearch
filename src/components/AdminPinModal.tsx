import { useEffect, useRef, useState } from 'react';
import { Delete, Eye, EyeOff, X } from 'lucide-react';
import { safeAvatarUrl } from '../services/accessService';
import type { UserProfile } from '../types/voter';

interface AdminPinModalProps {
  open: boolean;
  profile?: UserProfile;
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
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) === 1906779522;
}

export function AdminPinModal({ open, profile, onClose, onVerified }: AdminPinModalProps) {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [shaking, setShaking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setPin('');
      setShowPin(false);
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
    const digitsOnly = val.replace(/[^0-9]/g, '').slice(0, 6);
    setPin(digitsOnly);
    if (digitsOnly.length === 4 || digitsOnly.length === 6) {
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
    if (pin.length >= 6) return;
    const next = pin + key;
    setPin(next);
    if (next.length === 4 || next.length === 6) {
      void checkPin(next);
    }
  };

  const avatarSrc = safeAvatarUrl(profile?.avatar_url);
  const displayName = profile?.full_name && profile.full_name !== 'Guest Explorer' ? profile.full_name : 'Torik Hossain Bappy';
  const displayEmail = profile?.phone ? `${profile.phone} · admin` : 'itexpertsquad@gmail.com';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-md p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-sm rounded-[36px] bg-[#E8F0EE]/95 border border-white/80 shadow-[0_24px_64px_rgba(15,23,42,0.22)] p-6 relative flex flex-col items-center space-y-5 transition-transform ${
          shaking ? 'animate-pin-shake' : ''
        }`}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-5 top-5 w-9 h-9 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-700 flex items-center justify-center transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Rainbow Ring Avatar */}
        <div className="relative pt-2">
          <div className="w-24 h-24 rounded-full p-1 bg-gradient-to-tr from-violet-500 via-emerald-400 to-amber-400 shadow-lg flex items-center justify-center">
            <div className="w-full h-full rounded-full bg-white overflow-hidden flex items-center justify-center">
              {avatarSrc ? (
                <img src={avatarSrc} alt={displayName} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-[#115E46] text-white flex items-center justify-center text-2xl font-bold">
                  {displayName.charAt(0)}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* User Info Header */}
        <div className="text-center space-y-0.5">
          <h3 className="text-lg font-bold text-slate-900">{displayName}</h3>
          <p className="text-xs text-slate-500 font-medium">{displayEmail}</p>
        </div>

        {/* PIN Input Box with Eye Toggle */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void checkPin(pin);
          }}
          className="w-full space-y-4 flex flex-col items-center"
        >
          <div className="relative w-full">
            <input
              ref={inputRef}
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              maxLength={6}
              value={pin}
              onChange={(e) => handleChange(e.target.value)}
              aria-label="Admin PIN"
              placeholder="••••"
              className="w-full h-14 pl-12 pr-12 rounded-2xl bg-white/90 border border-slate-200 shadow-[inset_0_2px_8px_rgba(15,23,42,0.06)] text-center text-2xl font-mono font-bold tracking-[0.5em] text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0A6274]"
            />
            <button
              type="button"
              onClick={() => setShowPin((prev) => !prev)}
              aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              {showPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>

          {/* Keypad */}
          <div className="w-full grid grid-cols-3 gap-2 pt-1">
            {KEYPAD_ROWS.flat().map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handlePadTap(key)}
                className={`h-12 rounded-2xl font-bold text-base transition-all active:scale-95 flex items-center justify-center ${
                  key === 'C'
                    ? 'bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold'
                    : key === 'BACK'
                      ? 'bg-slate-100 text-slate-700 border border-slate-200'
                      : 'bg-white hover:bg-slate-50 text-slate-900 border border-slate-200/80 shadow-xs font-mono text-lg'
                }`}
              >
                {key === 'BACK' ? <Delete className="w-5 h-5" /> : key === 'C' ? 'C' : key}
              </button>
            ))}
          </div>

          {/* Submit Action Button */}
          <button
            type="submit"
            className="w-full h-13 rounded-2xl bg-gradient-to-r from-blue-600 via-[#0A6274] to-emerald-700 text-white text-sm font-bold shadow-[0_8px_20px_rgba(10,98,116,0.3)] hover:opacity-95 active:scale-[0.99] transition-all"
          >
            প্রবেশ করুন
          </button>
        </form>

        {/* Forgot PIN / Reset Link */}
        <button
          type="button"
          onClick={() => {
            onClose();
            alert('অ্যাডমিন পিন রিসেট করার জন্য Supabase ডাটাবেজ টেবিল চেক করুন।');
          }}
          className="text-xs font-bold text-blue-700 hover:underline pt-1"
        >
          পিন ভুলে গেছেন? / রিসেট করুন
        </button>
      </div>
    </div>
  );
}
