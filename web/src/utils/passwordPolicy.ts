export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_BYTES = 72;

const commonPasswords = new Set([
  'password',
  'password1',
  'password123',
  'passw0rd',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'letmein',
  'welcome1',
  'administrator',
  'changeme',
  'demopass123',
  'rivicq123',
]);

function byteLength(value: string): number {
  return encodeURIComponent(value).replace(/%[0-9A-F]{2}/gi, 'x').length;
}

function squash(value: string): string {
  return value
    .toLowerCase()
    .split('')
    .filter((char) => (char >= 'a' && char <= 'z') || (char >= '0' && char <= '9'))
    .join('');
}

export function passwordPolicyError(password: string, email = '', organisation = ''): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return 'Password must be at least 12 characters';
  }
  if (byteLength(password) > PASSWORD_MAX_BYTES) {
    return 'Password must be at most 72 bytes';
  }
  if (password.trim() !== password || password === '') {
    return 'Password must not begin or end with whitespace';
  }
  if (commonPasswords.has(password.toLowerCase())) {
    return 'Password is too common; choose a unique passphrase';
  }

  let lower = false;
  let upper = false;
  let digit = false;
  let symbol = false;
  for (const char of password) {
    if (char >= 'a' && char <= 'z') lower = true;
    else if (char >= 'A' && char <= 'Z') upper = true;
    else if (char >= '0' && char <= '9') digit = true;
    else symbol = true;
  }
  const classes = [lower, upper, digit, symbol].filter(Boolean).length;
  if (classes < 3) {
    return 'Password must mix at least three of: lowercase, uppercase, digits, symbols';
  }

  const squashed = squash(password);
  const local = squash(email.trim().toLowerCase().split('@')[0] ?? '');
  if (local.length >= 4 && squashed.includes(local)) {
    return 'Password must not contain your email address';
  }
  const org = squash(organisation);
  if (org.length >= 4 && squashed.includes(org)) {
    return 'Password must not contain your organization name';
  }

  return null;
}

export function isPasswordPolicyCompliant(password: string, email = '', organisation = ''): boolean {
  return passwordPolicyError(password, email, organisation) === null;
}
