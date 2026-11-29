import type {
  ExtensionActiveChallenge,
  ExtensionExchangeResponse,
  ExtensionStatusResponse,
  ProblemCompletionSummary,
} from '@codecrush/shared';
import {
  clearStoredSession,
  loadStoredSession,
  saveStoredSession,
  type StorageBackend,
  type StoredExtensionSession,
} from './storage';

export class ExtensionApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ExtensionApiError';
    this.status = status;
  }
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const json = (await response.json()) as { message?: string | string[]; error?: string };
    if (Array.isArray(json.message) && json.message.length > 0) {
      return json.message.join(', ');
    }
    if (typeof json.message === 'string' && json.message.trim()) {
      return json.message;
    }
    if (typeof json.error === 'string' && json.error.trim()) {
      return json.error;
    }
  } catch {
    // Fall back to HTTP status text when body is not JSON.
  }
  return `Request failed with HTTP ${response.status}`;
}

export async function pairWithCode(
  apiBaseUrl: string,
  input: {
    pairingCode: string;
    installationId: string;
    deviceName?: string;
  },
  storage?: StorageBackend,
): Promise<StoredExtensionSession> {
  const response = await fetch(`${apiBaseUrl}/extensions/pair`, {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new ExtensionApiError(response.status, await parseErrorMessage(response));
  }

  const data = (await response.json()) as ExtensionExchangeResponse;
  const session: StoredExtensionSession = {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    installationId: data.installationId,
    expiresAt: data.expiresAt,
    user: data.user,
  };
  await saveStoredSession(session, storage);
  return session;
}

async function refreshStoredSession(
  apiBaseUrl: string,
  session: StoredExtensionSession,
  storage?: StorageBackend,
): Promise<StoredExtensionSession> {
  const response = await fetch(`${apiBaseUrl}/extensions/refresh`, {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      refreshToken: session.refreshToken,
      installationId: session.installationId,
    }),
  });

  if (!response.ok) {
    await clearStoredSession(storage);
    throw new ExtensionApiError(
      response.status,
      'Your extension pairing expired or was revoked. Pair again from CodeCrush Settings.',
    );
  }

  const data = (await response.json()) as ExtensionExchangeResponse;
  const rotated: StoredExtensionSession = {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    installationId: data.installationId,
    expiresAt: data.expiresAt,
    user: data.user,
  };
  await saveStoredSession(rotated, storage);
  return rotated;
}

async function authedExtensionRequest<T>(
  apiBaseUrl: string,
  path: string,
  init: RequestInit = {},
  storage?: StorageBackend,
): Promise<T> {
  let session = await loadStoredSession(storage);
  if (!session) {
    throw new ExtensionApiError(401, 'Extension is not paired.');
  }

  const send = async (token: string) =>
    fetch(`${apiBaseUrl}${path}`, {
      ...init,
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
        Authorization: `Bearer ${token}`,
      },
    });

  let response = await send(session.accessToken);
  if (response.status === 401) {
    session = await refreshStoredSession(apiBaseUrl, session, storage);
    response = await send(session.accessToken);
    if (response.status === 401) {
      await clearStoredSession(storage);
      throw new ExtensionApiError(401, 'Extension session is invalid or revoked.');
    }
  }

  if (!response.ok) {
    throw new ExtensionApiError(response.status, await parseErrorMessage(response));
  }

  return (await response.json()) as T;
}

export function fetchExtensionStatus(
  apiBaseUrl: string,
  storage?: StorageBackend,
): Promise<ExtensionStatusResponse> {
  return authedExtensionRequest<ExtensionStatusResponse>(
    apiBaseUrl,
    '/extensions/status',
    { method: 'GET' },
    storage,
  );
}

export function fetchActiveLeetCodeChallenges(
  apiBaseUrl: string,
  tabUrl?: string,
  storage?: StorageBackend,
): Promise<{
  challenges: ExtensionActiveChallenge[];
  matchedSlug: string | null;
  matchingChallenge: ExtensionActiveChallenge | null;
}> {
  const qs = tabUrl ? `?tabUrl=${encodeURIComponent(tabUrl)}` : '';
  return authedExtensionRequest(
    apiBaseUrl,
    `/extensions/challenges/active${qs}`,
    { method: 'GET' },
    storage,
  );
}

export function confirmLeetCodeChallenge(
  apiBaseUrl: string,
  input: {
    launchId: string;
    externalProblemKey: string;
    tabUrl: string;
  },
  storage?: StorageBackend,
): Promise<ProblemCompletionSummary> {
  return authedExtensionRequest<ProblemCompletionSummary>(
    apiBaseUrl,
    '/extensions/challenges/confirm',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    storage,
  );
}

export function fetchRecentLeetCodeCompletions(
  apiBaseUrl: string,
  storage?: StorageBackend,
): Promise<ProblemCompletionSummary[]> {
  return authedExtensionRequest<ProblemCompletionSummary[]>(
    apiBaseUrl,
    '/extensions/completions/recent',
    { method: 'GET' },
    storage,
  );
}

export async function disconnectExtension(
  apiBaseUrl: string,
  storage?: StorageBackend,
): Promise<void> {
  try {
    await authedExtensionRequest<{ revoked: boolean }>(
      apiBaseUrl,
      '/extensions/logout',
      { method: 'POST', body: JSON.stringify({}) },
      storage,
    );
  } finally {
    await clearStoredSession(storage);
  }
}
