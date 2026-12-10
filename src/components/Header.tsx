import { memo } from 'react';
import { Bell, Database, RefreshCw, ShieldAlert, User, Zap } from 'lucide-react';
import { safeAvatarUrl } from '../services/accessService';
import type { UserProfile } from '../types/voter';

interface HeaderProps {
  profile: UserProfile;
  syncing: boolean;
  hasAnnouncement: boolean;
  superSpeedMode: boolean;
  onToggleSuperSpeedMode: () => void;
  onSyncNow: () => void;
  onOpenDatabaseHub: () => void;
  onOpenProfile: () => void;
  onOpenNotifications: () => void;
}

export const Header = memo(function Header({
  profile,
  syncing,
  hasAnnouncement,
  superSpeedMode,
  onToggleSuperSpeedMode,
  onSyncNow,
  onOpenDatabaseHub,
  onOpenProfile,
  onOpenNotifications,
}: HeaderProps) {
  const avatarSrc = safeAvatarUrl(profile.avatar_url);
  const statusDotColor =
    profile.status === 'APPROVED'
      ? 'bg-emerald-400'
      : profile.status === 'PENDING'
        ? 'bg-amber-400'
        : profile.status === 'BLOCKED'
          ? 'bg-rose-400'
          : 'bg-emerald-400';

  return (
    <header className="bg-gradient-to-r from-[#095E4B] via-[#0F7B64] to-[#1A947B] text-white pt-4 pb-12 sm:pb-14 px-4 sm:px-6 shadow-sm">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
        {/* Left: Circular Profile Avatar + Live Status Indicator */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open User Profile"
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-full p-0.5 bg-white/85 shadow-md shrink-0 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span className="w-full h-full rounded-full bg-gradient-to-br from-slate-100 to-emerald-100 text-emerald-900 flex items-center justify-center overflow-hidden">
              {profile.status === 'BLOCKED' ? (
                <ShieldAlert className="w-5 h-5 text-rose-600" />
              ) : avatarSrc ? (
                <img src={avatarSrc} alt={profile.full_name} className="w-full h-full object-cover" />
              ) : (
                <User className="w-6 h-6 text-emerald-800" />
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            className="flex items-center gap-2 text-left min-w-0 group"
          >
            <span className={`w-3 h-3 rounded-full shrink-0 shadow-xs ${statusDotColor}`} />
            <span className="hidden xs:flex items-center gap-1 opacity-75">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300/75" />
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300/50" />
            </span>
            <span className="hidden md:inline text-xs font-medium text-emerald-50/90 truncate max-w-[200px] ml-1 group-hover:underline">
              {profile.full_name} · {profile.status}
            </span>
          </button>
        </div>

        {/* Right: Super Speed Mode + Sync, Database Hub, Notifications */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleSuperSpeedMode}
            aria-pressed={superSpeedMode}
            aria-label={superSpeedMode ? 'সুপার স্পিড মুড চালু আছে — বন্ধ করতে ট্যাপ করুন' : 'সুপার স্পিড মুড চালু করুন'}
            title={superSpeedMode ? 'সুপার স্পিড মুড: চালু' : 'সুপার স্পিড মুড চালু করুন'}
            className={`h-10 sm:h-11 px-3 rounded-full border flex items-center gap-1.5 text-xs font-bold transition-colors active:scale-95 ${
              superSpeedMode
                ? 'bg-amber-300 text-slate-950 border-amber-200 shadow-xs'
                : 'bg-white/15 hover:bg-white/25 text-white border-white/25'
            }`}
          >
            <Zap className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">
              {superSpeedMode ? 'সুপার স্পিড: চালু' : 'সুপার স্পিড'}
            </span>
          </button>

          <button
            type="button"
            onClick={onSyncNow}
            aria-label="Sync and Refresh"
            title="Sync Device & Refresh"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center transition-colors active:scale-95"
          >
            <RefreshCw className={`w-4 h-4 sm:w-5 sm:h-5 ${syncing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onOpenDatabaseHub}
            aria-label="Open Database Hub"
            title="Database Hub"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center transition-colors active:scale-95"
          >
            <Database className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Announcements and Notifications"
            title="Announcements & Alerts"
            className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center transition-colors active:scale-95"
          >
            <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
            {hasAnnouncement && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-amber-300 ring-2 ring-[#0F7B64]" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
});
