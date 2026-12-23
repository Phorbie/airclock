// Where Google answers, for Sign in with Google and Google Calendar. Local tests
// point all of it at a stand-in (GOOGLE_BASE, only with ALLOW_PRIVATE=1).

export interface GoogleEnv {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_BASE?: string;
  ALLOW_PRIVATE?: string;
}

export function googleUrls(env: GoogleEnv) {
  const test = env.ALLOW_PRIVATE === '1' && env.GOOGLE_BASE;
  return test
    ? { auth: `${test}/auth`, token: `${test}/token`, revoke: `${test}/revoke`, api: test, issuers: [test] as string[] | undefined }
    : {
        auth: 'https://accounts.google.com/o/oauth2/v2/auth',
        token: 'https://oauth2.googleapis.com/token',
        revoke: 'https://oauth2.googleapis.com/revoke',
        api: 'https://www.googleapis.com',
        issuers: undefined as string[] | undefined,
      };
}

export const googleOn = (env: GoogleEnv) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

/** Tells Google to forget a token, so Air Clock can no longer use it. Best effort. */
export async function revokeToken(env: GoogleEnv, token: string) {
  try {
    await fetch(googleUrls(env).revoke, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(5_000),
    });
  } catch {}
}

/** What a sealed Google token is tied to (see seal.ts). */
export const tokenContext = (account: string, sub: string, kind: 'refresh' | 'access') => `${account}:google:${sub}:${kind}`;
