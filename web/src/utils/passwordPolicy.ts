export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 72;

export interface PasswordStrength {
  score: number;
  percent: number;
  label: string;
  color: 'error' | 'warning' | 'info' | 'success';
}

export function characterClassCount(password: string): number {
  let lower = false;
  let upper = false;
  let digit = false;
  let symbol = false;

  for (const char of password) {
    if (char >= 'a' && char <= 'z') lower = true;
    else if (char >= 'A' && char <= 'Z') upper = true;
    else if (char >= '0' && char <= '9') digit = true;
    else if (char.trim() !== '') symbol = true;
  }

  return [lower, upper, digit, symbol].filter(Boolean).length;
}

export function passwordStrength(password: string): PasswordStrength {
  let score = 0;
  if (password.length >= MIN_PASSWORD_LENGTH) score += 1;
  if (password.length >= 16) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;

  const bands: Array<Pick<PasswordStrength, 'label' | 'color'>> = [
    { label: 'Weak', color: 'error' },
    { label: 'Fair', color: 'warning' },
    { label: 'Good', color: 'info' },
    { label: 'Strong', color: 'success' },
    { label: 'Excellent', color: 'success' },
  ];
  const band = bands[score] ?? bands[0];
  return { score, percent: Math.min(100, (score / 4) * 100), ...band };
}
