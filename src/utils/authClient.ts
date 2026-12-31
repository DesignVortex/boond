import { createAuthClient } from '@neon/auth';
import { BetterAuthReactAdapter } from '@neon/auth/react/adapters';

const configuredAuthUrl = import.meta.env.VITE_NEON_AUTH_URL;
const authUrl =
  typeof window !== 'undefined' &&
  window.location.hostname.endsWith('.vercel.app')
    ? `${window.location.origin}/api/neon-auth`
    : configuredAuthUrl;

export const authClient = createAuthClient(authUrl, {
  adapter: BetterAuthReactAdapter(),
});

export async function getAuthBearerToken(): Promise<string | null> {
  try {
    const { data, error } = await authClient.token();
    if (error || !data?.token) {
      return null;
    }
    return data.token;
  } catch {
    return null;
  }
}
