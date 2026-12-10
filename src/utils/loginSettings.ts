export interface LoginFaqItem {
  id: string;
  title: string;
  answer: string;
}

export interface LoginSettingsConfig {
  intro_anim_enabled: boolean;
  intro_title: string;
  intro_subtitle: string;
  top_notice_enabled: boolean;
  top_notice_text: string;
  header_title: string;
  show_top_login_nav: boolean;
  hero_title: string;
  hero_subtitle: string;
  card1_title: string;
  card1_desc: string;
  card1_btn: string;
  card2_enabled: boolean;
  card2_title: string;
  card2_desc: string;
  card2_btn: string;
  login_title: string;
  login_subtitle: string;
  login_user_placeholder: string;
  login_pass_placeholder: string;
  login_captcha_placeholder: string;
  login_btn: string;
  forgot_link: string;
  faq_title: string;
  faq_items: LoginFaqItem[];
  portal_title: string;
  portal_body: string;
  feedback_btn: string;
  footer_org: string;
  footer_email: string;
  footer_helpline: string;
  footer_hours: string;
}

export const DEFAULT_LOGIN_SETTINGS: LoginSettingsConfig = {
  intro_anim_enabled: true,
  intro_title: 'বাংলাদেশ এনআইডি পোর্টাল',
  intro_subtitle: 'বাংলাদেশ নির্বাচন কমিশন · ডেস্কটপ সিস্টেম',
  top_notice_enabled: true,
  top_notice_text:
    'এখন সেবা চালু হয়েছে। যারা প্রবাসী বাংলাদেশী হিসেবে এ সিস্টেমে আবেদন করবেন, তাদেরকে শুধুমাত্র ইমেইলের মাধ্যমেই যাচাইকরণ কোড প্রেরণ করা হচ্ছে।',
  header_title: 'বাংলাদেশ নির্বাচন কমিশন',
  show_top_login_nav: false,
  hero_title: 'Bangladesh',
  hero_subtitle: 'NID Application System',
  card1_title: 'অ্যাকাউন্ট নেই?',
  card1_desc: 'আপনার যদি জাতীয় পরিচয়পত্র থাকে, তাহলে আপনি রেজিস্টার করতে পারেন',
  card1_btn: 'রেজিস্টার করুন',
  card2_enabled: false,
  card2_title: 'নতুন নিবন্ধনের জন্য আবেদন',
  card2_desc: 'আপনার অনলাইন ভোটার তথ্য খোঁজার নিবন্ধন না থাকলে আপনি নতুন নিবন্ধন করতে পারেন',
  card2_btn: 'আবেদন করুন',
  login_title: 'লগইন করুন',
  login_subtitle: 'আপনার যদি অনলাইন একাউন্ট থাকে তাহলে এখান থেকে লগইন করুন',
  login_user_placeholder: 'জাতীয় পরিচয়পত্র নম্বর অথবা ইউজারনেম',
  login_pass_placeholder: 'পাসওয়ার্ড',
  login_captcha_placeholder: 'ছবিতে প্রদর্শিত কোডটি প্রবেশ করান',
  login_btn: 'লগইন',
  forgot_link: 'পাসওয়ার্ড ভুলে গেলে',
  faq_title: 'সাধারণ জিজ্ঞাসা',
  faq_items: [
    {
      id: 'faq_1',
      title: 'সাধারণ নির্দেশনাবলী',
      answer:
        'এই ডেস্কটপ পোর্টালের মাধ্যমে অনুমোদিত ব্যবহারকারীরা জাতীয় পরিচয়পত্র নম্বর, ইউজারনেম বা নির্ধারিত পিন ব্যবহার করে লগইন করতে পারবেন। নতুন ব্যবহারকারীরা রেজিস্টার বাটন থেকে আবেদন জমা দিতে পারবেন।',
    },
    {
      id: 'faq_2',
      title: 'জাতীয় পরিচয়পত্র সংশোধন সংক্রান্ত জিজ্ঞাসা',
      answer:
        'ভোটার তথ্যে কোনো বানান বা জন্ম তারিখ যাচাইয়ের প্রয়োজন হলে ড্যাশবোর্ড থেকে সংশোধিত তথ্য ও এলাকা অনুসন্ধান করে স্লিপ ডাউনলোড করা যাবে।',
    },
    {
      id: 'faq_3',
      title: 'জাতীয় পরিচয়পত্র হারিয়ে গেলে করণীয়',
      answer:
        'জাতীয় পরিচয়পত্র হারিয়ে গেলে ভোটার সার্চ প্যানেল থেকে নাম, পিতার নাম ও জন্ম তারিখ দিয়ে ভোটার নম্বর খুঁজে বের করে স্মার্ট স্লিপ সংগ্রহ করুন।',
    },
    {
      id: 'faq_4',
      title: 'জাতীয় পরিচয়পত্র ও নিবন্ধন সংক্রান্ত জিজ্ঞাসা',
      answer:
        'নতুন নিবন্ধনের আবেদন জমা দেওয়ার পর অ্যাডমিন অনুমোদন প্রদান করলে সাথে সাথে আপনার ডেস্কটপ একাউন্ট সক্রিয় হয়ে যাবে।',
    },
  ],
  portal_title: 'বাংলাদেশ এনআইডি পোর্টাল',
  portal_body:
    'যারা জাতীয় পরিচয়পত্র পেয়েছেন তারা সংশোধন / ডুপ্লিকেট কপির জন্য আবেদন করতে পারবেন, যাদের জাতীয় পরিচয়পত্র নেই তারা নতুন নিবন্ধনের জন্য আবেদন করতে পারবেন। যারা ইতিমধ্যে নিবন্ধন করেছেন কিন্তু জাতীয় পরিচয়পত্রের কপি পান নি, তারা অ্যাকাউন্ট রেজিস্টার করে ডাউনলোড অপশন থেকে জাতীয় পরিচয়পত্রের কপি সংগ্রহ করতে পারবেন।',
  feedback_btn: 'আপনার মতামত থাকলে শেয়ার করুন',
  footer_org: 'বাংলাদেশ নির্বাচন কমিশন',
  footer_email: 'info@nidw.gov.bd',
  footer_helpline: '১০৫, +৮৮ ০১৭০৮-৫০১৭৫১',
  footer_hours: 'রবিবার-বৃহস্পতিবার, সকাল ৯:০০টা - বিকাল ৫:০০টা পর্যন্ত।',
};

function cleanText(val: unknown, fallback: string, maxLen = 600): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : fallback;
}

export function sanitizeLoginSettings(raw: unknown): LoginSettingsConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_LOGIN_SETTINGS,
      faq_items: DEFAULT_LOGIN_SETTINGS.faq_items.map((item) => ({ ...item })),
    };
  }
  const obj = raw as Record<string, unknown>;
  const rawFaqs = Array.isArray(obj.faq_items) ? obj.faq_items : [];

  const faq_items: LoginFaqItem[] = DEFAULT_LOGIN_SETTINGS.faq_items.map((def, idx) => {
    const candidate = rawFaqs[idx];
    if (candidate && typeof candidate === 'object') {
      const rec = candidate as Record<string, unknown>;
      return {
        id: typeof rec.id === 'string' && rec.id ? rec.id : def.id,
        title: cleanText(rec.title, def.title, 180),
        answer: cleanText(rec.answer, def.answer, 800),
      };
    }
    return { ...def };
  });

  return {
    intro_anim_enabled:
      typeof obj.intro_anim_enabled === 'boolean'
        ? obj.intro_anim_enabled
        : DEFAULT_LOGIN_SETTINGS.intro_anim_enabled,
    intro_title: cleanText(obj.intro_title, DEFAULT_LOGIN_SETTINGS.intro_title, 140),
    intro_subtitle: cleanText(obj.intro_subtitle, DEFAULT_LOGIN_SETTINGS.intro_subtitle, 160),
    top_notice_enabled:
      typeof obj.top_notice_enabled === 'boolean'
        ? obj.top_notice_enabled
        : DEFAULT_LOGIN_SETTINGS.top_notice_enabled,
    top_notice_text: cleanText(obj.top_notice_text, DEFAULT_LOGIN_SETTINGS.top_notice_text, 500),
    header_title: cleanText(obj.header_title, DEFAULT_LOGIN_SETTINGS.header_title, 140),
    show_top_login_nav:
      typeof obj.show_top_login_nav === 'boolean'
        ? obj.show_top_login_nav
        : DEFAULT_LOGIN_SETTINGS.show_top_login_nav,
    hero_title: cleanText(obj.hero_title, DEFAULT_LOGIN_SETTINGS.hero_title, 100),
    hero_subtitle: cleanText(obj.hero_subtitle, DEFAULT_LOGIN_SETTINGS.hero_subtitle, 140),
    card1_title: cleanText(obj.card1_title, DEFAULT_LOGIN_SETTINGS.card1_title, 120),
    card1_desc: cleanText(obj.card1_desc, DEFAULT_LOGIN_SETTINGS.card1_desc, 260),
    card1_btn: cleanText(obj.card1_btn, DEFAULT_LOGIN_SETTINGS.card1_btn, 60),
    card2_enabled:
      typeof obj.card2_enabled === 'boolean'
        ? obj.card2_enabled
        : DEFAULT_LOGIN_SETTINGS.card2_enabled,
    card2_title: cleanText(obj.card2_title, DEFAULT_LOGIN_SETTINGS.card2_title, 120),
    card2_desc: cleanText(obj.card2_desc, DEFAULT_LOGIN_SETTINGS.card2_desc, 260),
    card2_btn: cleanText(obj.card2_btn, DEFAULT_LOGIN_SETTINGS.card2_btn, 60),
    login_title: cleanText(obj.login_title, DEFAULT_LOGIN_SETTINGS.login_title, 120),
    login_subtitle: cleanText(obj.login_subtitle, DEFAULT_LOGIN_SETTINGS.login_subtitle, 220),
    login_user_placeholder: cleanText(
      obj.login_user_placeholder,
      DEFAULT_LOGIN_SETTINGS.login_user_placeholder,
      140,
    ),
    login_pass_placeholder: cleanText(
      obj.login_pass_placeholder,
      DEFAULT_LOGIN_SETTINGS.login_pass_placeholder,
      100,
    ),
    login_captcha_placeholder: cleanText(
      obj.login_captcha_placeholder,
      DEFAULT_LOGIN_SETTINGS.login_captcha_placeholder,
      140,
    ),
    login_btn: cleanText(obj.login_btn, DEFAULT_LOGIN_SETTINGS.login_btn, 60),
    forgot_link: cleanText(obj.forgot_link, DEFAULT_LOGIN_SETTINGS.forgot_link, 80),
    faq_title: cleanText(obj.faq_title, DEFAULT_LOGIN_SETTINGS.faq_title, 120),
    faq_items,
    portal_title: cleanText(obj.portal_title, DEFAULT_LOGIN_SETTINGS.portal_title, 140),
    portal_body: cleanText(obj.portal_body, DEFAULT_LOGIN_SETTINGS.portal_body, 1000),
    feedback_btn: cleanText(obj.feedback_btn, DEFAULT_LOGIN_SETTINGS.feedback_btn, 100),
    footer_org: cleanText(obj.footer_org, DEFAULT_LOGIN_SETTINGS.footer_org, 140),
    footer_email: cleanText(obj.footer_email, DEFAULT_LOGIN_SETTINGS.footer_email, 140),
    footer_helpline: cleanText(obj.footer_helpline, DEFAULT_LOGIN_SETTINGS.footer_helpline, 140),
    footer_hours: cleanText(obj.footer_hours, DEFAULT_LOGIN_SETTINGS.footer_hours, 200),
  };
}

const CAPTCHA_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789abcdefghjkmnpqrstuvwxyz';

export function generateCaptchaCode(length = 6): string {
  const size = Math.max(4, Math.min(8, Math.floor(length)));
  let out = '';
  for (let i = 0; i < size; i++) {
    const idx = Math.floor(Math.random() * CAPTCHA_ALPHABET.length);
    out += CAPTCHA_ALPHABET[idx];
  }
  return out;
}

export function verifyCaptchaInput(input: string, expected: string): boolean {
  const a = input.trim().toLowerCase();
  const b = expected.trim().toLowerCase();
  return a.length > 0 && a === b;
}

export function validatePortalLoginInput(
  identifier: string,
  passwordOrPin: string,
  captchaInput: string,
  expectedCaptcha: string,
): { ok: boolean; cleanPin: string; error?: string } {
  const cleanId = identifier.trim();
  const cleanPin = passwordOrPin.replace(/[^0-9]/g, '');

  if (!cleanId) {
    return { ok: false, cleanPin, error: 'জাতীয় পরিচয়পত্র নম্বর বা ইউজারনেম লিখুন।' };
  }
  if (cleanPin.length < 4 || cleanPin.length > 6) {
    return { ok: false, cleanPin, error: 'আপনার ৪ থেকে ৬ সংখ্যার পাসওয়ার্ড / পিন দিন।' };
  }
  if (!verifyCaptchaInput(captchaInput, expectedCaptcha)) {
    return { ok: false, cleanPin, error: 'ছবিতে প্রদর্শিত ক্যাপচা কোডটি সঠিক নয়।' };
  }
  return { ok: true, cleanPin };
}
