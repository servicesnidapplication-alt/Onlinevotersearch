import { KeyRound, Play, RotateCcw, Save } from 'lucide-react';
import {
  DEFAULT_LOGIN_SETTINGS,
  type LoginSettingsConfig,
} from '../utils/loginSettings';

interface AdminLoginSettingsTabProps {
  loginSettings: LoginSettingsConfig;
  saving: boolean;
  onChange: (next: LoginSettingsConfig) => void;
  onSave: (next: LoginSettingsConfig) => void;
  onPreviewIntro?: () => void;
}

export function AdminLoginSettingsTab({
  loginSettings,
  saving,
  onChange,
  onSave,
  onPreviewIntro,
}: AdminLoginSettingsTabProps) {
  const updateField = <K extends keyof LoginSettingsConfig>(
    key: K,
    value: LoginSettingsConfig[K],
  ) => {
    onChange({ ...loginSettings, [key]: value });
  };

  const updateFaqItem = (index: number, patch: { title?: string; answer?: string }) => {
    const nextFaqs = loginSettings.faq_items.map((item, idx) =>
      idx === index ? { ...item, ...patch } : item,
    );
    onChange({ ...loginSettings, faq_items: nextFaqs });
  };

  const handleResetDefaults = () => {
    const fresh: LoginSettingsConfig = {
      ...DEFAULT_LOGIN_SETTINGS,
      faq_items: DEFAULT_LOGIN_SETTINGS.faq_items.map((f) => ({ ...f })),
    };
    onChange(fresh);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Header Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#062E61] text-white flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              লগ ইন সেটিং (ডেস্কটপ লগইন পাতা কাস্টমাইজেশন)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              এখান থেকে লগইন পাতার প্রতিটি শিরোনাম, বাটন, জিজ্ঞাসা, ফুটার ও ওপেনিং অ্যানিমেশনের লেখা পরিবর্তন করতে পারবেন।
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            ডিফল্ট লেখা
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(loginSettings)}
            className="h-10 px-5 rounded-xl bg-[#062E61] hover:bg-[#042147] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'সেভ হচ্ছে...' : 'সব সেটিংস সেভ করুন'}
          </button>
        </div>
      </div>

      {/* 1. Opening Windows Animation & Top Red Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h4 className="text-sm font-extrabold text-slate-900">
              ১. ওপেনিং উইন্ডোজ অ্যানিমেশন (NID লোগো)
            </h4>
            <div className="flex items-center gap-2">
              {onPreviewIntro && (
                <button
                  type="button"
                  onClick={onPreviewIntro}
                  className="px-3 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 text-xs font-bold flex items-center gap-1"
                >
                  <Play className="w-3 h-3" />
                  প্রিভিউ
                </button>
              )}
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={loginSettings.intro_anim_enabled}
                  onChange={(e) => updateField('intro_anim_enabled', e.target.checked)}
                  className="rounded accent-[#062E61]"
                />
                চালু
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              অ্যানিমেশন প্রধান শিরোনাম
            </label>
            <input
              type="text"
              value={loginSettings.intro_title}
              onChange={(e) => updateField('intro_title', e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              অ্যানিমেশন উপ-শিরোনাম
            </label>
            <input
              type="text"
              value={loginSettings.intro_subtitle}
              onChange={(e) => updateField('intro_subtitle', e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h4 className="text-sm font-extrabold text-slate-900">
              ২. উপরের লাল নোটিফিকেশন বার (ডান থেকে বামে চলমান) ও হেডার
            </h4>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={loginSettings.top_notice_enabled}
                onChange={(e) => updateField('top_notice_enabled', e.target.checked)}
                className="rounded accent-[#A91016]"
              />
              বার দেখান
            </label>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              উপরের লাল নোটিফিকেশন লেখা (ডান পাশ থেকে বাম পাশে চলবে)
            </label>
            <textarea
              rows={2}
              value={loginSettings.top_notice_text}
              onChange={(e) => updateField('top_notice_text', e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-300 text-xs sm:text-sm"
            />
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                উপরের সাদা হেডার টাইটেল
              </label>
              <input
                type="text"
                value={loginSettings.header_title}
                onChange={(e) => updateField('header_title', e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <label className="h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={loginSettings.show_top_login_nav}
                onChange={(e) => updateField('show_top_login_nav', e.target.checked)}
                className="rounded accent-[#062E61]"
              />
              উপরের "লগইন" লিংক দেখান
            </label>
          </div>
        </div>
      </div>

      {/* 2. Hero Section & Two Glass Action Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
        <h4 className="text-sm font-extrabold text-slate-900 border-b border-slate-100 pb-2.5">
          ৩. হিরো ব্যানার শিরোনাম ও অ্যাকশন কার্ড
        </h4>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              হিরো বড় শিরোনাম (Hero Title)
            </label>
            <input
              type="text"
              value={loginSettings.hero_title}
              onChange={(e) => updateField('hero_title', e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              হিরো উপ-শিরোনাম (Hero Subtitle)
            </label>
            <input
              type="text"
              value={loginSettings.hero_subtitle}
              onChange={(e) => updateField('hero_subtitle', e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 pt-1">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <p className="text-xs font-extrabold text-[#062E61]">বাম কার্ড (রেজিস্টার কার্ড)</p>
            <input
              type="text"
              value={loginSettings.card1_title}
              onChange={(e) => updateField('card1_title', e.target.value)}
              placeholder="কার্ড শিরোনাম"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm"
            />
            <textarea
              rows={2}
              value={loginSettings.card1_desc}
              onChange={(e) => updateField('card1_desc', e.target.value)}
              placeholder="কার্ড বিবরণ"
              className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs"
            />
            <input
              type="text"
              value={loginSettings.card1_btn}
              onChange={(e) => updateField('card1_btn', e.target.value)}
              placeholder="বাটনের লেখা"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm font-semibold"
            />
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[#062E61]">ডান কার্ড (আবেদন কার্ড)</p>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={loginSettings.card2_enabled}
                  onChange={(e) => updateField('card2_enabled', e.target.checked)}
                  className="rounded accent-[#062E61]"
                />
                কার্ড দেখান
              </label>
            </div>
            <input
              type="text"
              disabled={!loginSettings.card2_enabled}
              value={loginSettings.card2_title}
              onChange={(e) => updateField('card2_title', e.target.value)}
              placeholder="কার্ড শিরোনাম"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm disabled:opacity-50"
            />
            <textarea
              rows={2}
              disabled={!loginSettings.card2_enabled}
              value={loginSettings.card2_desc}
              onChange={(e) => updateField('card2_desc', e.target.value)}
              placeholder="কার্ড বিবরণ"
              className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs disabled:opacity-50"
            />
            <input
              type="text"
              disabled={!loginSettings.card2_enabled}
              value={loginSettings.card2_btn}
              onChange={(e) => updateField('card2_btn', e.target.value)}
              placeholder="বাটনের লেখা"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm font-semibold disabled:opacity-50"
            />
          </div>
        </div>
      </div>

      {/* 3. Login Form Texts & FAQ Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
          <h4 className="text-sm font-extrabold text-slate-900 border-b border-slate-100 pb-2.5">
            ৪. লগইন ফরমের প্রতিটি লেখা
          </h4>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">লগইন শিরোনাম</label>
            <input
              type="text"
              value={loginSettings.login_title}
              onChange={(e) => updateField('login_title', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">লগইন বিবরণ</label>
            <input
              type="text"
              value={loginSettings.login_subtitle}
              onChange={(e) => updateField('login_subtitle', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ইউজারনেম / এনআইডি ইনপুট লেখা
            </label>
            <input
              type="text"
              value={loginSettings.login_user_placeholder}
              onChange={(e) => updateField('login_user_placeholder', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              পাসওয়ার্ড ইনপুট লেখা
            </label>
            <input
              type="text"
              value={loginSettings.login_pass_placeholder}
              onChange={(e) => updateField('login_pass_placeholder', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ক্যাপচা ইনপুট লেখা
            </label>
            <input
              type="text"
              value={loginSettings.login_captcha_placeholder}
              onChange={(e) => updateField('login_captcha_placeholder', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">লগইন বাটন</label>
              <input
                type="text"
                value={loginSettings.login_btn}
                onChange={(e) => updateField('login_btn', e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                পাসওয়ার্ড রিসেট লিংক
              </label>
              <input
                type="text"
                value={loginSettings.forgot_link}
                onChange={(e) => updateField('forgot_link', e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>
        </div>

        {/* 5. FAQ Section */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
          <h4 className="text-sm font-extrabold text-slate-900 border-b border-slate-100 pb-2.5">
            ৫. সাধারণ জিজ্ঞাসা (৪টি অপশন ও উত্তর)
          </h4>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">বিভাগের শিরোনাম</label>
            <input
              type="text"
              value={loginSettings.faq_title}
              onChange={(e) => updateField('faq_title', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
            {loginSettings.faq_items.map((item, idx) => (
              <div key={item.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <input
                  type="text"
                  value={item.title}
                  onChange={(e) => updateFaqItem(idx, { title: e.target.value })}
                  placeholder={`অপশন ${idx + 1} শিরোনাম`}
                  className="w-full h-8 px-2.5 rounded border border-slate-300 bg-white text-xs font-bold"
                />
                <textarea
                  rows={2}
                  value={item.answer}
                  onChange={(e) => updateFaqItem(idx, { answer: e.target.value })}
                  placeholder={`অপশন ${idx + 1} বিস্তারিত উত্তর`}
                  className="w-full p-2 rounded border border-slate-300 bg-white text-xs"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 6. Portal Banner & Footer Texts */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
        <h4 className="text-sm font-extrabold text-slate-900 border-b border-slate-100 pb-2.5">
          ৬. নিচের পোর্টাল তথ্য ও ফুটার যোগাযোগ
        </h4>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              পোর্টাল তথ্য শিরোনাম
            </label>
            <input
              type="text"
              value={loginSettings.portal_title}
              onChange={(e) => updateField('portal_title', e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              গোল মতামত বাটন লেখা
            </label>
            <input
              type="text"
              value={loginSettings.feedback_btn}
              onChange={(e) => updateField('feedback_btn', e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">পোর্টাল বিস্তারিত বিবরণ</label>
          <textarea
            rows={3}
            value={loginSettings.portal_body}
            onChange={(e) => updateField('portal_body', e.target.value)}
            className="w-full p-3 rounded-lg border border-slate-300 text-xs sm:text-sm"
          />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">ফুটার সংস্থার নাম</label>
            <input
              type="text"
              value={loginSettings.footer_org}
              onChange={(e) => updateField('footer_org', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">ই-মেইল</label>
            <input
              type="text"
              value={loginSettings.footer_email}
              onChange={(e) => updateField('footer_email', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">হেল্পলাইন</label>
            <input
              type="text"
              value={loginSettings.footer_helpline}
              onChange={(e) => updateField('footer_helpline', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">যোগাযোগের সময়</label>
            <input
              type="text"
              value={loginSettings.footer_hours}
              onChange={(e) => updateField('footer_hours', e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(loginSettings)}
            className="h-11 px-6 rounded-xl bg-[#062E61] hover:bg-[#042147] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'সেভ হচ্ছে...' : 'লগ ইন সেটিং সেভ করুন'}
          </button>
        </div>
      </div>
    </div>
  );
}
