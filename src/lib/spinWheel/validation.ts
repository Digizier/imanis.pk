// Shared Spin & Win Validation, PKT Date Helpers & Secure Web-Crypto RNG
// Compatible with both Node.js and Cloudflare Workers Edge Runtime

const DUMMY_WORDS = new Set([
  'test',
  'testing',
  'tester',
  'demo',
  'dummy',
  'fake',
  'sample',
  'asdf',
  'asdfg',
  'asdfgh',
  'qwerty',
  'qwert',
  'zxcv',
  'zxcvb',
  'hjkl',
  'abcd',
  'abcde',
  'admin',
  'user',
  'name',
  'fullname',
  'yourname',
  'none',
  'null',
  'undefined',
  'unknown',
  'anonymous',
  'guest',
  'temp',
  'spam',
  'xyz',
  'abc',
  'na',
  'n/a',
  'no',
  'ok',
  'hi',
  'hello',
  'aaa',
  'aaaa',
  'bbb',
  'xxx',
]);

const DISPOSABLE_OR_FAKE_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'fake.com',
  'dummy.com',
  'abc.com',
  'asdf.com',
  'mailinator.com',
  'tempmail.com',
  'temp-mail.org',
  'guerrillamail.com',
  'yopmail.com',
  '10minutemail.com',
  'throwawaymail.com',
  'trashmail.com',
  'dispostable.com',
  'sharklasers.com',
  'getnada.com',
]);

const FAKE_NUMBER_SUFFIXES = new Set([
  '0000000',
  '1111111',
  '2222222',
  '3333333',
  '4444444',
  '5555555',
  '6666666',
  '7777777',
  '8888888',
  '9999999',
  '1234567',
  '7654321',
  '0123456',
  '2345678',
  '3456789',
  '9876543',
]);

/**
 * Returns YYYY-MM-DD in Pakistan Standard Time (UTC+5).
 */
export function getPakistanDateString(date = new Date()): string {
  const pktMs = date.getTime() + 5 * 60 * 60 * 1000;
  return new Date(pktMs).toISOString().slice(0, 10);
}

/**
 * Returns remaining seconds until midnight PKT (minimum 60s).
 */
export function getSecondsUntilPakistanMidnight(date = new Date()): number {
  const pktMs = date.getTime() + 5 * 60 * 60 * 1000;
  const pktDate = new Date(pktMs);
  const nextMidnightPkt = Date.UTC(
    pktDate.getUTCFullYear(),
    pktDate.getUTCMonth(),
    pktDate.getUTCDate() + 1,
    0,
    0,
    0
  );
  return Math.max(60, Math.floor((nextMidnightPkt - pktMs) / 1000));
}

function hasKeyboardMashOrRepeat(token: string): boolean {
  const lower = token.toLowerCase().replace(/[^a-z]/g, '');
  if (!lower) return false;
  // 3+ identical consecutive chars (e.g. "aaa", "xxxx")
  if (/(.)\1{2,}/.test(lower)) return true;
  // Low diversity on longer tokens (e.g. "ababab")
  if (lower.length >= 5 && new Set(lower).size <= 2) return true;
  // Common keyboard mash sequences
  if (/(qwert|asdfg|zxcvb|hjkl|yuio|bnm)/.test(lower) && lower.length >= 4) return true;
  // 6+ letters with zero vowels
  if (lower.length >= 6 && !/[aeiouy]/.test(lower)) return true;
  return false;
}

export function validateGenuineName(rawName: string): { valid: boolean; cleaned?: string; error?: string } {
  const cleaned = (rawName || '').trim().replace(/\s+/g, ' ');
  if (cleaned.length < 3 || cleaned.length > 60) {
    return { valid: false, error: 'Please enter your full genuine name (at least 3 letters).' };
  }

  // Must only contain letters, spaces, dots, hyphens, apostrophes (no digits or spam symbols)
  if (!/^[a-zA-Z\s.'-]+$/.test(cleaned)) {
    return { valid: false, error: 'Please enter a valid name without numbers or special symbols.' };
  }

  const lettersOnly = cleaned.replace(/[^a-zA-Z]/g, '');
  if (lettersOnly.length < 3) {
    return { valid: false, error: 'Please enter your genuine name (minimum 3 alphabetic letters).' };
  }

  const tokens = cleaned
    .split(/[\s.]+/)
    .map((t) => t.replace(/[^a-zA-Z]/g, '').toLowerCase())
    .filter(Boolean);

  if (tokens.length === 0) {
    return { valid: false, error: 'Please enter a valid full name.' };
  }

  // Reject if all tokens or any main token is a known dummy word or mash
  const nonTitleTokens = tokens.filter((t) => !['mr', 'mrs', 'ms', 'miss', 'dr', 'm', 'muhammad', 'mohammad'].includes(t));
  const checkTokens = nonTitleTokens.length > 0 ? nonTitleTokens : tokens;

  if (checkTokens.every((t) => DUMMY_WORDS.has(t))) {
    return { valid: false, error: 'Dummy or test names are not allowed. Please enter your real name.' };
  }

  for (const t of checkTokens) {
    if (DUMMY_WORDS.has(t) && t.length >= 3) {
      return { valid: false, error: 'Please enter your genuine name — test/dummy entries are blocked.' };
    }
    if (hasKeyboardMashOrRepeat(t)) {
      return { valid: false, error: 'Please enter a real, readable name to unlock your free spin.' };
    }
  }

  if (hasKeyboardMashOrRepeat(lettersOnly)) {
    return { valid: false, error: 'Please enter your real name without repeated characters.' };
  }

  return { valid: true, cleaned };
}

export function validateGenuineEmail(rawEmail: string): { valid: boolean; cleaned?: string; error?: string } {
  const cleaned = (rawEmail || '').trim().toLowerCase();
  if (!cleaned || cleaned.length > 120) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }

  const match = cleaned.match(/^([a-z0-9._%+-]+)@([a-z0-9.-]+\.[a-z]{2,})$/);
  if (!match) {
    return { valid: false, error: 'Please enter a valid email address (e.g. name@gmail.com).' };
  }

  const [, localPart, domain] = match;
  const localAlphaNum = localPart.replace(/[^a-z0-9]/g, '');

  if (localAlphaNum.length < 3) {
    return { valid: false, error: 'Please enter a genuine email address.' };
  }

  if (DISPOSABLE_OR_FAKE_DOMAINS.has(domain)) {
    return { valid: false, error: 'Temporary or fake email domains are not allowed.' };
  }

  // Reject identical local + domain root like abc@abc.com or test@test.com
  const domainRoot = domain.split('.')[0];
  if (localAlphaNum === domainRoot && DUMMY_WORDS.has(localAlphaNum)) {
    return { valid: false, error: 'Please enter your real email address (dummy emails cannot spin).' };
  }

  if (DUMMY_WORDS.has(localAlphaNum) || /^(test|fake|dummy|asdf|qwerty)\d*$/.test(localAlphaNum)) {
    return { valid: false, error: 'Dummy email addresses are not allowed. Please enter your real email.' };
  }

  if (new Set(localAlphaNum).size <= 2 && localAlphaNum.length >= 4) {
    return { valid: false, error: 'Please enter a genuine email address.' };
  }

  return { valid: true, cleaned };
}

export function normalizePakistanPhone(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (digits.startsWith('0092') && digits.length === 14) {
    return '0' + digits.slice(4);
  }
  if (digits.startsWith('92') && digits.length === 12) {
    return '0' + digits.slice(2);
  }
  if (digits.startsWith('3') && digits.length === 10) {
    return '0' + digits;
  }
  return digits;
}

export function validatePakistanPhone(rawPhone: string): { valid: boolean; normalized?: string; error?: string } {
  const normalized = normalizePakistanPhone(rawPhone);

  if (!/^03[0-7][0-9]{8}$/.test(normalized)) {
    return {
      valid: false,
      error: 'Please enter a valid 11-digit Pakistani mobile number (e.g. 03XX XXXXXXX).',
    };
  }

  const lastNine = normalized.slice(2);
  const lastSeven = normalized.slice(4);

  // Reject identical digits (e.g. 03000000000) or < 3 unique digits across last 9 digits
  if (new Set(lastNine).size < 3) {
    return {
      valid: false,
      error: 'Please enter a genuine active mobile number (repeated digits not allowed).',
    };
  }

  // Reject sequential/dummy endings like 03121234567 or 03000000000
  if (FAKE_NUMBER_SUFFIXES.has(lastSeven) || normalized === '03012345678' || normalized === '03123456789') {
    return {
      valid: false,
      error: 'Dummy or sequential phone numbers are not allowed. Enter your real mobile number.',
    };
  }

  return { valid: true, normalized };
}

export interface ValidatedSpinLead {
  name: string;
  email: string;
  phone: string;
  phoneNormalized: string;
}

export function validateSpinLeadInput(input: {
  name?: string;
  email?: string;
  phone?: string;
}): { valid: boolean; error?: string; normalized?: ValidatedSpinLead } {
  const nameCheck = validateGenuineName(input.name || '');
  if (!nameCheck.valid || !nameCheck.cleaned) {
    return { valid: false, error: nameCheck.error };
  }

  const emailCheck = validateGenuineEmail(input.email || '');
  if (!emailCheck.valid || !emailCheck.cleaned) {
    return { valid: false, error: emailCheck.error };
  }

  const phoneCheck = validatePakistanPhone(input.phone || '');
  if (!phoneCheck.valid || !phoneCheck.normalized) {
    return { valid: false, error: phoneCheck.error };
  }

  return {
    valid: true,
    normalized: {
      name: nameCheck.cleaned,
      email: emailCheck.cleaned,
      phone: phoneCheck.normalized,
      phoneNormalized: phoneCheck.normalized,
    },
  };
}

/**
 * Cryptographically uniform random float in [0, 1) using Web Crypto API.
 */
function cryptoRandomFloat(): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] / 4294967296;
}

/**
 * Picks a winning segment strictly from active, non-zero-chance segments with weight > 0.
 */
export function pickWeightedSegment<
  T extends { is_active?: boolean; is_zero_chance?: boolean; probability_weight?: number | string }
>(segments: T[]): T | null {
  const eligible = segments.filter(
    (s) => s.is_active !== false && !s.is_zero_chance && Number(s.probability_weight || 0) > 0
  );

  if (eligible.length === 0) return null;

  const totalWeight = eligible.reduce((sum, s) => sum + Number(s.probability_weight || 0), 0);
  if (totalWeight <= 0) return null;

  let roll = cryptoRandomFloat() * totalWeight;
  for (const seg of eligible) {
    roll -= Number(seg.probability_weight || 0);
    if (roll <= 0) return seg;
  }

  return eligible[eligible.length - 1];
}

export function generateSpinPrizeCode(prefix = 'IMN'): string {
  const cleanPrefix = (prefix || 'IMN')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6) || 'IMN';
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  const num = (100000 + (arr[0] % 900000)).toString();
  return `${cleanPrefix}-${num}`;
}

export async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
