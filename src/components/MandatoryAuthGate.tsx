import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  Menu,
  MessageSquare,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { EC_LOGO_PATH } from '../config/constants';
import type { ConstituencyEntry } from '../config/constants';
import {
  loginWithPortalCredentials,
  safeAvatarUrl,
  startNewApplicationAfterLogout,
  submitMandatoryApplication,
} from '../services/accessService';
import type { AppControlConfig, UserProfile } from '../types/voter';
import {
  DEFAULT_LOGIN_SETTINGS,
  generateCaptchaCode,
  sanitizeLoginSettings,
  validatePortalLoginInput,
} from '../utils/loginSettings';
import { CaptchaCanvas } from './CaptchaCanvas';
import { ElectionEmblem } from './ElectionEmblem';
import { NirbachonBuildingArt } from './NirbachonBuildingArt';
import { PhotoEditorInput } from './PhotoEditorInput';

interface MandatoryAuthGateProps {
  profile: UserProfile;
  isDeviceKilled: boolean;
  constituencies: ConstituencyEntry[];
  appConfig?: AppControlConfig;
  tapProgress: number;
  onAdminSecretTap: () => void;
  onOpenAdminPinModal?: () => void;
  onProfileUpdated: (next: UserProfile) => void;
  onRefreshStatus: () => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function MandatoryAuthGate({
  profile,
  isDeviceKilled,
  constituencies,
  appConfig,
  tapProgress,
  onAdminSecretTap,
  onOpenAdminPinModal,
  onProfileUpdated,
  onRefreshStatus,
  onNotify,
}: MandatoryAuthGateProps) {
  const ls = useMemo(
    () =>
      appConfig?.login_settings
        ? sanitizeLoginSettings(appConfig.login_settings)
        : DEFAULT_LOGIN_SETTINGS,
    [appConfig?.login_settings],
  );

  const [noticeDismissed, setNoticeDismissed] = useState(false);
  const [navMenuOpen, setNavMenuOpen] = useState(false);

  // Desktop Login Form state
  const [identifier, setIdentifier] = useState(() =>
    profile.phone || (profile.full_name !== 'Guest Explorer' ? profile.full_name : '') || '',
  );
  const [passwordPin, setPasswordPin] = useState('');
  const [captchaCode, setCaptchaCode] = useState(() => generateCaptchaCode(6));
  const [captchaInput, setCaptchaInput] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // FAQ interactive expansion
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);

  // Modals: Registration/Apply, Forgot Password, Feedback
  const [registerModalMode, setRegisterModalMode] = useState<'register' | 'apply' | null>(null);
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [feedbackText, setFeedbackText] = useState('');

  // Registration Form state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [requestedArea, setRequestedArea] = useState('All');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loginSectionRef = useRef<HTMLElement>(null);
  const faqSectionRef = useRef<HTMLElement>(null);

  const refreshCaptcha = () => {
    setCaptchaCode(generateCaptchaCode(6));
    setCaptchaInput('');
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshStatus();
      onNotify('সার্ভার থেকে সর্বশেষ স্ট্যাটাস যাচাই করা হয়েছে', 'info');
    } finally {
      setRefreshing(false);
    }
  };

  const handlePortalLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validatePortalLoginInput(identifier, passwordPin, captchaInput, captchaCode);
    if (!check.ok) {
      onNotify(check.error || 'তথ্য সঠিক নয়।', 'warning');
      if (check.error?.includes('ক্যাপচা')) {
        refreshCaptcha();
      }
      return;
    }

    setLoggingIn(true);
    try {
      const res = await loginWithPortalCredentials(identifier, check.cleanPin);
      if (!res.ok || !res.profile) {
        onNotify(res.error || 'ইউজারনেম বা পাসওয়ার্ড সঠিক নয়।', 'error');
        refreshCaptcha();
        return;
      }
      onProfileUpdated(res.profile);
      if (res.profile.status === 'PENDING') {
        onNotify('আপনার আবেদন এখনো অনুমোদনের অপেক্ষায় রয়েছে।', 'info');
      } else {
        onNotify(`স্বাগতম, ${res.profile.full_name}`, 'success');
      }
    } finally {
      setLoggingIn(false);
    }
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const cleanPin = pin.replace(/[^0-9]/g, '');

    if (!/^[A-Za-z][A-Za-z .'-]{1,59}$/.test(cleanName)) {
      onNotify('নাম অবশ্যই শুধুমাত্র ইংরেজি অক্ষরে লিখতে হবে (যেমন: Md Torik Hossain)।', 'warning');
      return;
    }
    if (cleanPhone.length < 10 || cleanPhone.length > 15) {
      onNotify('সঠিক মোবাইল নম্বর দিন (ন্যূনতম ১০ সংখ্যা)।', 'warning');
      return;
    }
    if (cleanPin.length < 4 || cleanPin.length > 6) {
      onNotify('৪ থেকে ৬ সংখ্যার পিন কোড দিন।', 'warning');
      return;
    }
    if (!safeAvatarUrl(avatarUrl)) {
      onNotify('অনুগ্রহ করে আপনার একটি ছবি আপলোড করুন।', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      if (profile.logged_out && profile.status === 'APPROVED') {
        await startNewApplicationAfterLogout(profile);
      }
      const res = await submitMandatoryApplication({
        full_name: cleanName,
        phone: cleanPhone,
        pin: cleanPin,
        avatar_url: avatarUrl,
        requested_area: requestedArea || 'All',
      });
      if (!res.syncedToCloud || !res.profile) {
        onNotify(res.error || 'আবেদন জমা দেওয়া যায়নি।', 'error');
        if (res.profile) onProfileUpdated(res.profile);
        return;
      }
      onProfileUpdated(res.profile);
      setRegisterModalMode(null);
      setIdentifier(cleanPhone);
      onNotify('আবেদন সফলভাবে জমা হয়েছে! অ্যাডমিন অনুমোদনের অপেক্ষায়।', 'success');
    } finally {
      setSubmitting(false);
    }
  };

  // Device Killed Lock Screen (Permanent unless Admin deletes row)
  if (isDeviceKilled || profile.status === 'BLOCKED') {
    return (
      <div className="desktop-portal-shell min-h-screen bg-[#EEF2F6] flex items-center justify-center p-10">
        <div className="w-full max-w-xl bg-white rounded-xl border border-rose-200 shadow-lg p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <Ban className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-extrabold text-rose-950">
              ডিভাইসটি স্থায়ীভাবে বন্ধ (ব্লক) করা হয়েছে
            </h1>
            <p className="text-sm text-rose-800 leading-relaxed">
              অ্যাডমিন কর্তৃক এই কম্পিউটার/ল্যাপটপটি স্থায়ীভাবে বন্ধ করা হয়েছে। এই ডিভাইস থেকে আর নতুন আবেদন বা ডাটাবেজ ব্যবহার করা যাবে না।
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-600 break-all">
            Device ID: {profile.device_fingerprint}
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="px-6 h-11 rounded-md bg-[#062E61] hover:bg-[#042147] text-white text-sm font-bold inline-flex items-center justify-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            স্ট্যাটাস যাচাই করুন
          </button>
          <div className="pt-2">
            <ElectionEmblem onTap={onAdminSecretTap} tapProgress={tapProgress} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="desktop-portal-shell min-h-screen bg-white text-slate-900 flex flex-col">
      {/* 1. Top Red Announcement Bar (Right-to-Left Moving Notification Ticker) */}
      {ls.top_notice_enabled && !noticeDismissed && (
        <div
          role="region"
          aria-label="পোর্টাল ঘোষণা"
          className="nid-notice-bar bg-[#A91016] text-white text-xs font-medium py-2 pl-4 pr-11 relative flex items-center overflow-hidden"
        >
          <div className="w-full overflow-hidden">
            <span className="nid-notice-marquee-keep">{ls.top_notice_text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNoticeDismissed(true)}
            aria-label="ঘোষণা বার বন্ধ করুন"
            className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded bg-[#A91016] hover:bg-white/15 flex items-center justify-center text-white/90 z-10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. White Top Header Navbar */}
      <header className="bg-white border-b border-slate-200 relative z-30">
        <div className="max-w-[1200px] mx-auto px-8 h-[68px] flex items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onAdminSecretTap}
              aria-label="বাংলাদেশ নির্বাচন কমিশন লোগো"
              title="বাংলাদেশ নির্বাচন কমিশন"
              className="w-16 h-16 rounded-full bg-white border border-slate-200 shadow-md p-1.5 flex items-center justify-center translate-y-2 shrink-0 hover:scale-105 transition-transform"
            >
              <img
                src={EC_LOGO_PATH}
                alt={ls.header_title}
                className="w-full h-full object-contain rounded-full"
              />
            </button>
            <span className="text-lg font-bold text-slate-800 truncate">{ls.header_title}</span>
          </div>

          <div className="flex items-center gap-6 shrink-0">
            <nav aria-label="Desktop Portal Navigation" className="flex items-center gap-6 text-sm font-medium text-slate-700">
              {ls.show_top_login_nav && (
                <button
                  type="button"
                  onClick={() => loginSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  className="hover:text-[#062E61] transition-colors"
                >
                  {ls.login_btn}
                </button>
              )}
              <button
                type="button"
                onClick={() => setRegisterModalMode('register')}
                className="hover:text-[#062E61] transition-colors"
              >
                {ls.card1_btn}
              </button>
              <button
                type="button"
                onClick={() => faqSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="hover:text-[#062E61] transition-colors"
              >
                {ls.faq_title}
              </button>
            </nav>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNavMenuOpen((prev) => !prev)}
                aria-expanded={navMenuOpen}
                aria-label="পোর্টাল মেনু"
                className="w-10 h-10 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 flex items-center justify-center transition-colors"
              >
                <Menu className="w-5 h-5" />
              </button>

              {navMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-lg bg-white border border-slate-200 shadow-xl py-1.5 z-50 text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setNavMenuOpen(false);
                      setRegisterModalMode('register');
                    }}
                    className="w-full px-4 py-2 text-left hover:bg-slate-50 text-slate-800 font-medium"
                  >
                    {ls.card1_btn}
                  </button>
                  {ls.card2_enabled && (
                    <button
                      type="button"
                      onClick={() => {
                        setNavMenuOpen(false);
                        setRegisterModalMode('apply');
                      }}
                      className="w-full px-4 py-2 text-left hover:bg-slate-50 text-slate-800 font-medium"
                    >
                      {ls.card2_btn}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setNavMenuOpen(false);
                      void handleRefresh();
                    }}
                    className="w-full px-4 py-2 text-left hover:bg-slate-50 text-slate-800 font-medium"
                  >
                    স্ট্যাটাস যাচাই করুন
                  </button>
                  {onOpenAdminPinModal && (
                    <button
                      type="button"
                      onClick={() => {
                        setNavMenuOpen(false);
                        onOpenAdminPinModal();
                      }}
                      className="w-full px-4 py-2 text-left hover:bg-slate-50 text-[#062E61] font-bold border-t border-slate-100 mt-1 pt-2"
                    >
                      অ্যাডমিন প্যানেল / লগ ইন সেটিং
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* 3. Hero Banner with Nirbachon Bhaban Architecture + Deep Navy Gradient + 2 Glass Cards */}
      <section className="relative overflow-hidden bg-[#06244C] text-white">
        <NirbachonBuildingArt />

        <div className="relative z-10 max-w-[1200px] mx-auto px-10 py-14">
          <div className="max-w-[600px]">
            <h1 className="text-[52px] leading-[1.08] font-bold tracking-tight text-white">
              {ls.hero_title}
            </h1>
            <p className="text-[30px] leading-snug font-normal text-white/95 mt-1">
              {ls.hero_subtitle}
            </p>

            {/* Hero Action Cards */}
            <div className={ls.card2_enabled ? 'grid grid-cols-2 gap-6 mt-8' : 'mt-8 max-w-[295px]'}>
              {/* Left Card: Register */}
              <div className="rounded-lg border border-white/35 bg-white/10 backdrop-blur-xs p-5 flex flex-col justify-between min-h-[210px]">
                <div className="space-y-2.5">
                  <h2 className="text-base font-bold text-white">{ls.card1_title}</h2>
                  <p className="text-xs leading-relaxed text-white/90">{ls.card1_desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setRegisterModalMode('register')}
                  className="mt-5 w-full h-11 rounded bg-white hover:bg-slate-100 text-slate-900 text-sm font-bold shadow-sm transition-colors"
                >
                  {ls.card1_btn}
                </button>
              </div>

              {/* Right Card: New Application (Hidden unless enabled by Admin) */}
              {ls.card2_enabled && (
                <div className="rounded-lg border border-white/35 bg-white/10 backdrop-blur-xs p-5 flex flex-col justify-between min-h-[210px]">
                  <div className="space-y-2.5">
                    <h2 className="text-base font-bold text-white">{ls.card2_title}</h2>
                    <p className="text-xs leading-relaxed text-white/90">{ls.card2_desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRegisterModalMode('apply')}
                    className="mt-5 w-full h-11 rounded border border-white/75 bg-white/10 hover:bg-white/20 text-white text-sm font-bold transition-colors"
                  >
                    {ls.card2_btn}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Middle 2-Column Split Section: Login Form (Left) & General FAQ (Right) */}
      <main className="bg-white flex-1">
        <div className="max-w-[1200px] mx-auto px-10 py-14 grid grid-cols-12 gap-12 items-start">
          {/* Left Column: Login Form */}
          <section ref={loginSectionRef} className="col-span-5 space-y-5">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">{ls.login_title}</h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{ls.login_subtitle}</p>
            </div>

            {/* Inline Pending Approval Notice when a Desktop User is waiting on Admin approval */}
            {profile.status === 'PENDING' && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="min-w-0 text-xs">
                    <p className="font-bold text-amber-950">
                      আবেদন অনুমোদনের অপেক্ষায় ({profile.full_name})
                    </p>
                    <p className="text-amber-800 font-mono mt-0.5 truncate">UID: {profile.uid}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={handleRefresh}
                  className="px-3 h-8 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  যাচাই
                </button>
              </div>
            )}

            <form onSubmit={handlePortalLoginSubmit} className="space-y-3.5">
              <div>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={ls.login_user_placeholder}
                  aria-label={ls.login_user_placeholder}
                  className="w-full h-11 px-4 rounded bg-[#E6EEF8] border border-transparent focus:border-[#062E61] focus:bg-white text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={passwordPin}
                  onChange={(e) => setPasswordPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                  placeholder={ls.login_pass_placeholder}
                  aria-label={ls.login_pass_placeholder}
                  className="w-full h-11 px-4 rounded bg-[#E6EEF8] border border-transparent focus:border-[#062E61] focus:bg-white text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none transition-colors"
                />
              </div>

              {/* Captcha Graphic + Refresh */}
              <CaptchaCanvas code={captchaCode} onRefresh={refreshCaptcha} />

              <div>
                <input
                  type="text"
                  autoComplete="off"
                  value={captchaInput}
                  onChange={(e) => setCaptchaInput(e.target.value)}
                  placeholder={ls.login_captcha_placeholder}
                  aria-label={ls.login_captcha_placeholder}
                  className="w-full h-11 px-4 rounded bg-[#E6EEF8] border border-transparent focus:border-[#062E61] focus:bg-white text-sm font-mono text-slate-900 placeholder:font-sans placeholder:text-slate-500 focus:outline-none transition-colors"
                />
              </div>

              <div className="flex items-center gap-6 pt-1">
                <button
                  type="submit"
                  disabled={loggingIn}
                  className="px-7 h-10 rounded bg-[#062E61] hover:bg-[#042147] text-white text-sm font-bold flex items-center gap-2 disabled:opacity-60 transition-colors"
                >
                  {loggingIn && <Loader2 className="w-4 h-4 animate-spin" />}
                  {ls.login_btn}
                </button>

                <button
                  type="button"
                  onClick={() => setForgotModalOpen(true)}
                  className="text-sm font-medium text-[#062E61] underline underline-offset-4 hover:text-blue-700"
                >
                  {ls.forgot_link}
                </button>
              </div>
            </form>
          </section>

          {/* Right Column: General FAQ (সাধারণ জিজ্ঞাসা) */}
          <section ref={faqSectionRef} className="col-span-7 space-y-5">
            <h2 className="text-2xl font-bold text-slate-900">{ls.faq_title}</h2>

            <div className="space-y-3.5">
              {ls.faq_items.map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden transition-colors hover:border-slate-300"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left"
                    >
                      <span className="text-sm font-semibold text-slate-800">{item.title}</span>
                      <ArrowRight
                        className={`w-4 h-4 text-slate-700 shrink-0 transition-transform ${
                          isOpen ? 'rotate-90 text-[#062E61]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 pt-1 border-t border-slate-100 text-xs sm:text-sm text-slate-600 leading-relaxed bg-slate-50/70">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* 5. Lower Info Banner (বাংলাদেশ এনআইডি পোর্টাল) + Floating Feedback Badge */}
        <section className="bg-[#EEF3F9] py-14 relative border-t border-slate-200/70">
          <div className="max-w-[920px] mx-auto px-10 text-center space-y-4">
            <h2 className="text-2xl font-bold text-slate-900">{ls.portal_title}</h2>
            <p className="text-sm text-slate-700 leading-7">{ls.portal_body}</p>
          </div>

          {/* Floating Navy Feedback Circle (Matches Reference Screenshot) */}
          <button
            type="button"
            onClick={() => setFeedbackModalOpen(true)}
            className="absolute right-10 -bottom-8 z-20 w-28 h-28 rounded-full bg-[#062E61] hover:bg-[#042147] text-white text-xs font-bold shadow-xl ring-4 ring-white flex items-center justify-center text-center p-3 leading-snug transition-transform hover:scale-105"
          >
            {ls.feedback_btn}
          </button>
        </section>
      </main>

      {/* 6. Dark Navy Footer */}
      <footer className="bg-[#04234B] text-white py-10">
        <div className="max-w-[1200px] mx-auto px-10 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onAdminSecretTap}
            className="flex items-center gap-4 text-left group"
          >
            <img
              src={EC_LOGO_PATH}
              alt={ls.footer_org}
              className="w-16 h-16 rounded-full bg-white p-1 object-contain shrink-0"
            />
            <div>
              <span className="text-base font-bold text-white group-hover:underline">
                {ls.footer_org}
              </span>
              {tapProgress > 0 && tapProgress < 5 && (
                <p className="text-[10px] text-sky-300 mt-0.5">{tapProgress}/5</p>
              )}
            </div>
          </button>

          <div className="text-xs leading-6 text-slate-200 space-y-1 text-right">
            <p>
              <span className="font-semibold text-white">ই-মেইল:</span> {ls.footer_email}
            </p>
            <p className="tabular-nums">
              <span className="font-semibold text-white">হেল্পলাইন:</span> {ls.footer_helpline}
            </p>
            <p>
              <span className="font-semibold text-white">যোগাযোগের সময়:</span> {ls.footer_hours}
            </p>
          </div>
        </div>
      </footer>

      {/* Desktop Registration / New Application Modal (Opened from Register / Apply Buttons) */}
      {registerModalMode && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRegisterModalMode(null);
          }}
        >
          <div className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="bg-[#062E61] text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-sky-300" />
                <div>
                  <h3 className="text-base font-bold">
                    {registerModalMode === 'register' ? ls.card1_btn : ls.card2_btn}
                  </h3>
                  <p className="text-xs text-sky-100/85">
                    ডেস্কটপ ও ল্যাপটপ সিস্টেমে প্রবেশের জন্য আবেদন ফরম পূরণ করুন
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRegisterModalMode(null)}
                aria-label="Close registration modal"
                className="w-8 h-8 rounded hover:bg-white/15 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitApplication} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              <PhotoEditorInput value={avatarUrl} onChange={setAvatarUrl} />

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#062E61]" />
                  পূর্ণ নাম (শুধুমাত্র ইংরেজিতে / English Name)
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value.replace(/[^A-Za-z .'-]/g, ''))}
                  placeholder="e.g. Md. Torik Hossain"
                  className="w-full h-11 px-3.5 rounded bg-[#E6EEF8] border border-transparent focus:border-[#062E61] focus:bg-white text-sm text-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#062E61]" />
                    মোবাইল নম্বর / আইডি
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    maxLength={15}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="01XXXXXXXXX"
                    className="w-full h-11 px-3.5 rounded bg-[#E6EEF8] border border-transparent focus:border-[#062E61] focus:bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#062E61]" />
                    পাসওয়ার্ড / পিন কোড (৪-৬ সংখ্যা)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    required
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                    placeholder="••••"
                    className="w-full h-11 px-3.5 rounded bg-[#E6EEF8] border border-transparent focus:border-[#062E61] focus:bg-white text-base font-mono font-bold tracking-[0.4em] text-slate-900 pin-mask-numeric focus:outline-none"
                  />
                </div>
              </div>

              {constituencies.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    কাঙ্ক্ষিত এলাকা / আসন
                  </label>
                  <select
                    value={requestedArea}
                    onChange={(e) => setRequestedArea(e.target.value)}
                    className="w-full h-11 px-3.5 rounded bg-[#E6EEF8] border border-transparent focus:border-[#062E61] focus:bg-white text-sm font-medium text-slate-900 focus:outline-none"
                  >
                    <option value="All">সব আসন (All)</option>
                    {constituencies.map((c) => (
                      <option key={c.id} value={c.bnLabel || c.label}>
                        {c.bnLabel || c.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRegisterModalMode(null)}
                  className="px-5 h-11 rounded border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 h-11 rounded bg-[#062E61] hover:bg-[#042147] text-white text-sm font-bold flex items-center gap-2 disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  {submitting ? 'জমা হচ্ছে...' : 'আবেদন জমা দিন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Forgot Password Modal */}
      {forgotModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setForgotModalOpen(false);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#062E61]" />
                {ls.forgot_link}
              </h3>
              <button
                type="button"
                onClick={() => setForgotModalOpen(false)}
                className="w-8 h-8 rounded hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              আপনার পিন/পাসওয়ার্ড ভুলে গেলে নিচের হেল্পলাইন অথবা ইমেইলের মাধ্যমে অ্যাডমিনের সাথে যোগাযোগ করুন, অথবা নতুন আবেদন জমা দিন।
            </p>
            <div className="p-3.5 rounded-lg bg-[#EEF3F9] border border-slate-200 text-xs space-y-1">
              <p>
                <span className="font-bold">ই-মেইল:</span> {ls.footer_email}
              </p>
              <p>
                <span className="font-bold">হেল্পলাইন:</span> {ls.footer_helpline}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setForgotModalOpen(false);
                  setRegisterModalMode('register');
                }}
                className="px-4 h-10 rounded bg-[#062E61] text-white text-xs font-bold"
              >
                {ls.card1_btn}
              </button>
              <button
                type="button"
                onClick={() => setForgotModalOpen(false)}
                className="px-4 h-10 rounded border border-slate-300 text-slate-700 text-xs font-bold"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Feedback Modal */}
      {feedbackModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFeedbackModalOpen(false);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#062E61]" />
                {ls.feedback_btn}
              </h3>
              <button
                type="button"
                onClick={() => setFeedbackModalOpen(false)}
                className="w-8 h-8 rounded hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={4}
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder="আপনার মূল্যবান মতামত বা পরামর্শ লিখুন..."
              className="w-full p-3 rounded bg-[#E6EEF8] border border-transparent focus:border-[#062E61] focus:bg-white text-sm text-slate-900 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFeedbackModalOpen(false)}
                className="px-4 h-10 rounded border border-slate-300 text-slate-700 text-xs font-bold"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!feedbackText.trim()) {
                    onNotify('অনুগ্রহ করে আপনার মতামত লিখুন।', 'warning');
                    return;
                  }
                  setFeedbackText('');
                  setFeedbackModalOpen(false);
                  onNotify('আপনার মতামত সফলভাবে গ্রহণ করা হয়েছে। ধন্যবাদ!', 'success');
                }}
                className="px-5 h-10 rounded bg-[#062E61] hover:bg-[#042147] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                পাঠান
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
