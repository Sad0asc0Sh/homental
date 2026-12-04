import { expect, test } from '@playwright/test';
import { api, setTokens } from '../../packages/api-client/src/api';

test('an in-flight refresh cannot replace a new login or retry as the new user', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<string | null> = [];
  let beginRefresh!: () => void;
  const refreshStarted = new Promise<void>((resolve) => { beginRefresh = resolve; });
  let finishRefresh!: (response: Response) => void;
  const refreshResponse = new Promise<Response>((resolve) => { finishRefresh = resolve; });

  globalThis.fetch = async (input, init) => {
    if (String(input).endsWith('/auth/refresh')) {
      beginRefresh();
      return refreshResponse;
    }
    const bearer = new Headers(init?.headers).get('Authorization');
    calls.push(bearer);
    return bearer === 'Bearer new-access'
      ? Response.json({ wallet: { balance: '123' } })
      : Response.json({}, { status: 401 });
  };

  try {
    setTokens('old-access', 'old-refresh');
    const pending = api.walletMe().catch((error: unknown) => error);
    await refreshStarted;
    setTokens('new-access', 'new-refresh');
    finishRefresh(Response.json({ accessToken: 'stale-access', refreshToken: 'stale-refresh' }));
    await expect(pending).resolves.toMatchObject({ statusCode: 401 });
    await expect(api.walletMe()).resolves.toMatchObject({ wallet: { balance: '123' } });
    expect(calls).toEqual(['Bearer old-access', 'Bearer new-access']);
  } finally {
    globalThis.fetch = originalFetch;
    setTokens(null, null);
  }
});
