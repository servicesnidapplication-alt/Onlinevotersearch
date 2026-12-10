import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  LogOut,
  RefreshCw,
  ShieldAlert,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { safeAvatarUrl } from '../services/accessService';
import type { UserProfile } from '../types/voter';
import { copyToClipboard } from '../utils/bengali';

interface UserProfileModalProps {
  open: boolean;
  profile: UserProfile;
  onClose: () => void;
  onOpenAdminPanel?: () => void;
  onRefreshStatus: () => Promise<void>;
  onSubmitRequest: (payload: {
    full_name: string;
    phone: string;
    requested_area: string;
    note: string;
  }) => Promise<void>;
  onLogout: () => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function UserProfileModal({
  open,
  profile,
  onClose,
  onOpenAdminPanel,
  onRefreshStatus,
  onSubmitRequest,
  onLogout,
  onNotify,
}: UserProfileModalProps) {
  const [fullName, setFullName] = useState(
    profile.full_name === 'Guest Explorer' ? '' : profile.full_name,
  );
  const [phone, setPhone] = useState(profile.phone || '');
  const [area, setArea] = useState(
    profile.assigned_area && profile.assigned_area !== 'Unassigned' ? profile.assigned_area : '',
  );
  const [note, setNote] = useState(profile.request_note || '');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  if (!open) return null;

  const avatarSrc = safeAvatarUrl(profile.avatar_url);

  const handleCopy = async (label: string, val: string) => {
    const ok = await copyToClipboard(val);
    if (ok) onNotify(`${label} কপি হয়েছে`, 'success');
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshStatus();
      onNotify('সার্ভারের সাথে স্ট্যাটাস সিঙ্ক হয়েছে', 'info');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !area.trim()) {
      onNotify('অনুগ্রহ করে নাম এবং এলাকা পূরণ করুন।', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitRequest({
        full_name: fullName,
        phone,
        requested_area: area,
        note,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogoutClick = async () => {
    setLoggingOut(true);
    try {
      await onLogout();
      onClose();
    } finally {
      setLoggingOut(false);
    }
  };

  const statusConfig = {
    DEMO: {
      icon: Clock,
      label: 'অপেক্ষমাণ আবেদন',
      desc: 'অ্যাপ্লিকেশন ব্যবহারের জন্য আবেদন জমা দিন।',
      cls: 'bg-slate-50 border-slate-200 text-slate-800',
    },
    PENDING: {
      icon: Clock,
      label: 'অনুমোদনের অপেক্ষায় (Pending)',
      desc: 'আপনার আবেদনটি যাচাই করা হচ্ছে। অ্যাডমিন অনুমোদন দিলে সব সুবিধা চালু হবে।',
      cls: 'bg-amber-50 border-amber-200 text-amber-900',
    },
    APPROVED: {
      icon: CheckCircle2,
      label: 'অনুমোদিত ব্যবহারকারী (Approved)',
      desc: 'আপনার ডিভাইসটি অনুমোদিত। আপনি পূর্ণাঙ্গ ডাটাবেজ ও ভোটার স্লিপ সুবিধা ব্যবহার করতে পারবেন।',
      cls: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    },
    BLOCKED: {
      icon: ShieldAlert,
      label: 'ডিভাইস স্থায়ীভাবে বন্ধ (Blocked)',
      desc: 'অ্যাডমিন কর্তৃক এই ডিভাইসটি বন্ধ করা হয়েছে।',
      cls: 'bg-rose-50 border-rose-200 text-rose-900',
    },
  }[profile.status];

  const StatusIcon = statusConfig.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-3 sm:p-4">
      <div className="w-full max-w-lg rounded-3xl rgb-border-subtle shadow-2xl max-h-[90vh] flex flex-col">
        <div className="bg-white rounded-3xl flex flex-col max-h-[90vh] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 overflow-hidden flex items-center justify-center shrink-0">
                {avatarSrc ? (
                  <img src={avatarSrc} alt={profile.full_name} className="w-full h-full object-cover" />
                ) : (
                  <User className="w-6 h-6 text-emerald-800" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                  {profile.full_name}
                </h2>
                <p className="text-xs text-slate-500 font-mono truncate tabular-nums">
                  {profile.phone || 'ব্যবহারকারী প্রোফাইল'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile modal"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 overflow-y-auto space-y-5 flex-1">
            {/* Status Summary */}
            <div className={`p-4 rounded-xl border ${statusConfig.cls}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <StatusIcon className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold">{statusConfig.label}</p>
                    <p className="text-xs mt-1 leading-relaxed opacity-90">{statusConfig.desc}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/80 border border-current/15 text-xs font-semibold flex items-center gap-1.5 shrink-0 hover:bg-white transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  Sync
                </button>
              </div>
            </div>

            {/* Device Identity Table */}
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
              <div className="flex items-center justify-between px-4 py-3 gap-3">
                <span className="text-xs font-medium text-slate-500">User UID</span>
                <div className="flex items-center gap-2 min-w-0">
                  <code className="text-xs font-mono font-semibold text-slate-900 truncate tabular-nums">
                    {profile.uid}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy('User UID', profile.uid)}
                    className="p-1.5 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-900"
                    title="Copy UID"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between px-4 py-3 gap-3">
                <span className="text-xs font-medium text-slate-500">Device Fingerprint</span>
                <div className="flex items-center gap-2 min-w-0">
                  <code className="text-xs font-mono text-slate-700 truncate tabular-nums">
                    {profile.device_fingerprint}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy('Fingerprint', profile.device_fingerprint)}
                    className="p-1.5 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-900"
                    title="Copy Fingerprint"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between px-4 py-3 gap-3">
                <span className="text-xs font-medium text-slate-500">নির্ধারিত এলাকা</span>
                <span className="text-xs font-semibold text-slate-900">
                  {profile.assigned_area || 'All'}
                </span>
              </div>

              <div className="flex items-center justify-between px-4 py-3 gap-3">
                <span className="text-xs font-medium text-slate-500">Role</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900 capitalize">{profile.role}</span>
                  {profile.role === 'admin' && onOpenAdminPanel && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdminPanel();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold shadow-xs transition-colors"
                    >
                      অ্যাডমিন প্যানেল খুলুন
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Update Details Form */}
            {profile.status !== 'BLOCKED' && (
              <form onSubmit={handleSubmit} className="space-y-3 pt-1">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-blue-600" />
                  তথ্য হালনাগাদ করুন
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Full Name (English)</label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value.replace(/[^A-Za-z .'-]/g, ''))}
                      placeholder="e.g. Md. Torik Hossain"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="01XXXXXXXXX"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">এলাকা / আসন</label>
                  <input
                    type="text"
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    placeholder="e.g. Narayanganj-5"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">অ্যাডমিনের জন্য নোট</label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Polling center / reference"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors"
                >
                  {submitting ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য সংরক্ষণ করুন'}
                </button>
              </form>
            )}
          </div>

          {/* Bottom Logout Button */}
          {profile.status !== 'BLOCKED' && (
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 shrink-0">
              <button
                type="button"
                disabled={loggingOut}
                onClick={handleLogoutClick}
                className="w-full h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                {loggingOut ? 'লগআউট হচ্ছে...' : 'লগআউট করুন (Logout)'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

