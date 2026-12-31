/** Returns the normalised URL when it is a plain https link, otherwise undefined. */
export function safeHttpsUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return undefined;
    return `https://${url.host}${url.pathname}${url.search}${url.hash}`;
  } catch {
    return undefined;
  }
}

const OAUTH_AUTHORIZE_ORIGIN = {
  github: 'https://github.com',
  google: 'https://accounts.google.com',
} as const;

/** Accepts only the provider's own sign-in origin, so a bad API response cannot redirect elsewhere. */
export function oauthRedirectUrl(provider: keyof typeof OAUTH_AUTHORIZE_ORIGIN, value: unknown): string {
  const origin = OAUTH_AUTHORIZE_ORIGIN[provider];
  const href = safeHttpsUrl(value);
  const url = href ? new URL(href) : undefined;
  if (url?.origin !== origin) {
    throw new Error('The sign-in address returned by the server is not valid.');
  }
  return `${origin}${url.pathname}${url.search}`;
}
