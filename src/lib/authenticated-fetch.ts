/** Read the current session for each API request, including after token refresh. */
export function createAuthenticatedFetch(getToken: () => Promise<string | undefined>, fetchImpl: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    const token = await getToken();
    if (!token) throw new Error('Sign in to use Claro.');
    const headers = new Headers(init?.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return fetchImpl(input, { ...init, headers });
  };
}
