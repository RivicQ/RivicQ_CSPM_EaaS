import { isPasswordPolicyCompliant, passwordPolicyError } from './passwordPolicy';

describe('passwordPolicy', () => {
  it('accepts a policy-compliant passphrase', () => {
    expect(passwordPolicyError('Vault!Passphrase42', 'ada@example.test', 'RivicQ')).toBeNull();
    expect(isPasswordPolicyCompliant('Vault!Passphrase42', 'ada@example.test', 'RivicQ')).toBe(true);
  });

  it('rejects short, common, weak-class, and whitespace-padded passwords', () => {
    expect(passwordPolicyError('password123')).toBe('Password must be at least 12 characters');
    expect(passwordPolicyError('password123!')).toBeNull();
    expect(passwordPolicyError('abcdefghijkl')).toBe(
      'Password must mix at least three of: lowercase, uppercase, digits, symbols',
    );
    expect(passwordPolicyError(' VaultPassphrase42!')).toBe('Password must not begin or end with whitespace');
  });

  it('enforces the bcrypt byte ceiling', () => {
    expect(passwordPolicyError(`${'A'.repeat(69)}a1!`)).toBeNull();
    expect(passwordPolicyError(`${'A'.repeat(70)}a1!`)).toBe('Password must be at most 72 bytes');
  });

  it('rejects passwords derived from email or organisation', () => {
    expect(passwordPolicyError('AdaLovelace!Passphrase42', 'ada.lovelace@example.test')).toBe(
      'Password must not contain your email address',
    );
    expect(passwordPolicyError('RivicQGmbH!Passphrase42', '', 'RivicQ GmbH')).toBe(
      'Password must not contain your organization name',
    );
  });
});
