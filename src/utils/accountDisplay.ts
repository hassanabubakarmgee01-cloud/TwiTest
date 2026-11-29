import { User } from 'firebase/auth';
import { CHARACTER_ASSETS } from '../data/twitestData';
import { UserProfileDoc } from '../firebase';

export type TwinGender = 'boy' | 'girl';
export type SignInMethod = 'google' | 'phone' | 'facebook' | 'guest';

const BOY_FIRST_NAMES = new Set([
  'aminu', 'abubakar', 'mohammed', 'muhammad', 'mohamed', 'muhammed', 'ibrahim',
  'yusuf', 'usman', 'umar', 'ali', 'aliyu', 'musa', 'sadiq', 'hassan', 'hussain',
  'hussein', 'adam', 'adamu', 'ahmed', 'ahmad', 'bilal', 'idris', 'bashir', 'lawal',
  'sani', 'kabir', 'kabiru', 'abdullahi', 'abdul', 'abdulrahman', 'faisal', 'suleiman',
  'salisu', 'mansur', 'nasir', 'nasiru', 'mustapha', 'mustafa', 'jibril', 'ismail',
  'haruna', 'isa', 'yakubu', 'shehu', 'auwal', 'hamisu', 'hamza', 'yahya', 'nura',
  'garba', 'bello', 'bala', 'danjuma', 'tunde', 'babatunde', 'femi', 'wale', 'dapo',
  'kola', 'biodun', 'olamide', 'segun', 'kunle', 'adebayo', 'chidi', 'emeka', 'chinedu',
  'nnamdi', 'ikechukwu', 'uche', 'obinna', 'nonso', 'tochukwu', 'chukwu', 'victor',
  'john', 'james', 'david', 'daniel', 'michael', 'samuel', 'peter', 'paul', 'mark',
  'luke', 'matthew', 'andrew', 'joseph', 'thomas', 'charles', 'george', 'henry',
  'edward', 'william', 'robert', 'richard', 'stephen', 'steven', 'patrick', 'simon',
  'alex', 'alexander', 'kevin', 'brian', 'chris', 'christopher', 'ryan', 'josh',
  'joshua', 'liam', 'noah', 'oliver', 'elijah', 'lucas', 'mason', 'ethan', 'logan',
  'jacob', 'leo', 'jack', 'benjamin', 'nathan', 'caleb', 'isaac', 'aaron', 'eric',
  'jason', 'justin', 'brandon', 'tyler', 'austin', 'dylan', 'omar', 'tariq', 'zaid',
  'khalid', 'samir', 'karim', 'rashid', 'malik', 'amir', 'faruk', 'farooq', 'lukman',
]);

const GIRL_FIRST_NAMES = new Set([
  'amina', 'aminat', 'aminatu', 'fatima', 'fatimah', 'zainab', 'zeinab', 'aisha',
  'ayesha', 'hauwa', 'halima', 'halimah', 'khadija', 'khadijah', 'maryam', 'mariam',
  'rahma', 'rahmah', 'safiya', 'safiyya', 'sadiya', 'hadiza', 'hafsat', 'hafsa',
  'bilkisu', 'jamila', 'jamilah', 'nafisa', 'nafisat', 'rukayya', 'ruqayya', 'binta',
  'asma', 'asmau', 'lubabatu', 'samira', 'yasmin', 'jasmine', 'salma', 'nadia',
  'farida', 'faridah', 'zahra', 'zara', 'amina', 'folake', 'funke', 'sade', 'tolu',
  'temi', 'ngozi', 'chidinma', 'ada', 'amaka', 'chioma', 'ifeoma', 'nneka', 'blessing',
  'mercy', 'patience', 'precious', 'favor', 'favour', 'joy', 'peace', 'faith', 'hope',
  'grace', 'charity', 'comfort', 'deborah', 'esther', 'ruth', 'hannah', 'sarah',
  'sara', 'mary', 'maria', 'rebecca', 'rachel', 'abigail', 'victoria', 'elizabeth',
  'jennifer', 'jessica', 'ashley', 'amanda', 'stephanie', 'michelle', 'nicole',
  'lauren', 'megan', 'natalie', 'emma', 'olivia', 'ava', 'sophia', 'sofia', 'mia',
  'amelia', 'charlotte', 'chloe', 'emily', 'lily', 'ella', 'isabella', 'claire',
  'anna', 'julia', 'alice', 'lucy', 'katie', 'kate', 'susan', 'linda', 'patricia',
]);

export function inferGenderFromProfile(
  displayName?: string | null,
  email?: string | null,
  photoURL?: string | null
): TwinGender {
  if (photoURL === CHARACTER_ASSETS.boyAvatar) return 'boy';
  if (photoURL === CHARACTER_ASSETS.girlAvatar) return 'girl';

  const nameTokens = (displayName || '')
    .trim()
    .toLowerCase()
    .split(/[\s._\-0-9]+/)
    .filter(Boolean);

  for (const token of nameTokens) {
    if (BOY_FIRST_NAMES.has(token)) return 'boy';
    if (GIRL_FIRST_NAMES.has(token)) return 'girl';
  }

  const emailLocal = (email || '').split('@')[0].toLowerCase();
  const emailTokens = emailLocal.split(/[._\-0-9]+/).filter(Boolean);
  for (const token of emailTokens) {
    if (BOY_FIRST_NAMES.has(token)) return 'boy';
    if (GIRL_FIRST_NAMES.has(token)) return 'girl';
  }

  for (const name of BOY_FIRST_NAMES) {
    if (name.length >= 4 && emailLocal.startsWith(name)) return 'boy';
  }
  for (const name of GIRL_FIRST_NAMES) {
    if (name.length >= 4 && emailLocal.startsWith(name)) return 'girl';
  }

  return 'girl';
}

export interface AccountDisplaySummary {
  provider: SignInMethod;
  providerLabel: string;
  identifierLabel: string;
  maskedIdentifier: string;
}

export function maskEmailAddress(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) {
    return maskGenericString(trimmed);
  }
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);

  if (local.length === 1) {
    return `*@${domain}`;
  }
  if (local.length === 2) {
    return `${local[0]}*@${domain}`;
  }
  if (local.length <= 4) {
    return `${local[0]}${'*'.repeat(local.length - 2)}${local.slice(-1)}@${domain}`;
  }

  const starsCount = Math.min(8, Math.max(4, local.length - 4));
  return `${local.slice(0, 2)}${'*'.repeat(starsCount)}${local.slice(-2)}@${domain}`;
}

export function maskPhoneNumber(phone: string): string {
  const compact = phone.trim().replace(/\s+/g, '');
  if (!compact) return 'Not available';
  if (compact.length <= 4) {
    return `${compact[0]}***`;
  }
  if (compact.length <= 7) {
    return `${compact.slice(0, 2)}${'*'.repeat(compact.length - 4)}${compact.slice(-2)}`;
  }
  const prefixLen = compact.startsWith('+') ? 4 : 3;
  const starsCount = Math.min(6, Math.max(4, compact.length - prefixLen - 2));
  return `${compact.slice(0, prefixLen)}${'*'.repeat(starsCount)}${compact.slice(-2)}`;
}

export function maskGenericString(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return 'Hidden';
  if (trimmed.length <= 2) return `${trimmed[0]}*`;
  if (trimmed.length <= 4) return `${trimmed[0]}**${trimmed.slice(-1)}`;
  const starsCount = Math.min(8, Math.max(4, trimmed.length - 4));
  return `${trimmed.slice(0, 2)}${'*'.repeat(starsCount)}${trimmed.slice(-2)}`;
}

export function maskIdentifierByType(
  rawValue: string,
  provider: SignInMethod
): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return 'Not available';
  if (trimmed.includes('@')) {
    return maskEmailAddress(trimmed);
  }
  if (provider === 'phone' || /^\+?\d[\d\s\-()]{5,}$/.test(trimmed)) {
    return maskPhoneNumber(trimmed);
  }
  return maskGenericString(trimmed);
}

export function getAccountSummary(
  authUser: User | null,
  userProfile: UserProfileDoc | null
): AccountDisplaySummary {
  if (!authUser && !userProfile) {
    return {
      provider: 'guest',
      providerLabel: 'Guest Mode',
      identifierLabel: 'Account',
      maskedIdentifier: 'Not signed in',
    };
  }

  const providerId = authUser?.providerData?.[0]?.providerId || '';
  let provider: SignInMethod = 'google';
  let providerLabel = 'Google Account';
  let identifierLabel = 'Email';

  if (providerId === 'phone') {
    provider = 'phone';
    providerLabel = 'Phone Number';
    identifierLabel = 'Phone No.';
  } else if (providerId === 'facebook.com') {
    provider = 'facebook';
    providerLabel = 'Facebook Account';
    identifierLabel = 'Facebook';
  }

  const rawIdentifier =
    (provider === 'phone'
      ? authUser?.phoneNumber || userProfile?.email
      : authUser?.email ||
        authUser?.providerData?.[0]?.email ||
        authUser?.phoneNumber ||
        userProfile?.email ||
        authUser?.displayName ||
        authUser?.uid) || '';

  return {
    provider,
    providerLabel,
    identifierLabel,
    maskedIdentifier: maskIdentifierByType(rawIdentifier, provider),
  };
}
