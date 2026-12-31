/** Returns the normalised URL when it is a plain https link, otherwise undefined. */
export function safeHttpsUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return undefined;
    return url.href;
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
  const href = safeHttpsUrl(value);
  if (!href || new URL(href).origin !== OAUTH_AUTHORIZE_ORIGIN[provider]) {
    throw new Error('The sign-in address returned by the server is not valid.');
  }
  return href;
}
