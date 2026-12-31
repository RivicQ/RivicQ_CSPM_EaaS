import { oauthRedirectUrl, safeHttpsUrl } from './safeUrl';

describe('safeHttpsUrl', () => {
  it('accepts https links', () => {
    expect(safeHttpsUrl('https://docs.rivicq.com/aws')).toBe('https://docs.rivicq.com/aws');
  });
  it.each(['javascript:alert(1)', 'http://example.com', 'data:text/html,x', '//evil.test', 'https://a@evil.test', '', undefined])(
    'rejects %p',
    (value) => expect(safeHttpsUrl(value)).toBeUndefined(),
  );
});

describe('oauthRedirectUrl', () => {
  it('accepts the provider origin', () => {
    const url = 'https://github.com/login/oauth/authorize?client_id=x';
    expect(oauthRedirectUrl('github', url)).toBe(url);
  });
  it.each(['https://github.com.evil.test/login', 'https://evil.test', 'https://accounts.google.com/o/oauth2'])('rejects %s for GitHub', (url) =>
    expect(() => oauthRedirectUrl('github', url)).toThrow(),
  );
});
