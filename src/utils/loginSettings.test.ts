import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOGIN_SETTINGS,
  generateCaptchaCode,
  sanitizeLoginSettings,
  validatePortalLoginInput,
  verifyCaptchaInput,
} from './loginSettings';

test('sanitizeLoginSettings returns defaults when input is missing and preserves custom edits', () => {
  const def = sanitizeLoginSettings(null);
  assert.equal(def.hero_title, 'Bangladesh');
  assert.equal(def.faq_items.length, 4);
  assert.equal(def.intro_anim_enabled, true);
  assert.equal(def.show_top_login_nav, false);
  assert.equal(def.card2_enabled, false);

  const custom = sanitizeLoginSettings({
    hero_title: '  Digital Voter Portal  ',
    login_btn: 'প্রবেশ করুন',
    intro_anim_enabled: false,
    show_top_login_nav: true,
    card2_enabled: true,
    faq_items: [{ id: 'faq_1', title: 'নতুন প্রশ্ন', answer: 'নতুন উত্তর' }],
  });
  assert.equal(custom.hero_title, 'Digital Voter Portal');
  assert.equal(custom.login_btn, 'প্রবেশ করুন');
  assert.equal(custom.intro_anim_enabled, false);
  assert.equal(custom.show_top_login_nav, true);
  assert.equal(custom.card2_enabled, true);
  assert.equal(custom.faq_items[0]?.title, 'নতুন প্রশ্ন');
  assert.equal(custom.faq_items[0]?.answer, 'নতুন উত্তর');
  assert.equal(custom.faq_items[1]?.title, DEFAULT_LOGIN_SETTINGS.faq_items[1].title);
});

test('generateCaptchaCode and verifyCaptchaInput work case-insensitively without ambiguous glyphs', () => {
  const code = generateCaptchaCode(6);
  assert.equal(code.length, 6);
  assert.equal(/[01OIl]/.test(code), false);
  assert.equal(verifyCaptchaInput(code.toLowerCase(), code), true);
  assert.equal(verifyCaptchaInput(code.toUpperCase(), code), true);
  assert.equal(verifyCaptchaInput('WRONG1', code), false);
  assert.equal(verifyCaptchaInput('', ''), false);
});

test('validatePortalLoginInput enforces identifier, 4-6 digit PIN, and captcha match', () => {
  const emptyId = validatePortalLoginInput(' ', '1234', 'Ab34Cd', 'Ab34Cd');
  assert.equal(emptyId.ok, false);

  const badPin = validatePortalLoginInput('01711000000', '12', 'Ab34Cd', 'Ab34Cd');
  assert.equal(badPin.ok, false);

  const badCaptcha = validatePortalLoginInput('01711000000', '1234', 'XXXXXX', 'Ab34Cd');
  assert.equal(badCaptcha.ok, false);

  const valid = validatePortalLoginInput('01711000000', '1234', 'ab34cd', 'Ab34Cd');
  assert.equal(valid.ok, true);
  assert.equal(valid.cleanPin, '1234');
});
