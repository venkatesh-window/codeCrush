import type { AuthSessionResponse } from '@codecrush/shared';
import { useAuthStore } from '@/features/auth/store/authStore';

export const API_BASE_URL = (
  (import.meta.env['VITE_API_BASE_URL'] as string | undefined) ?? 'http://localhost:3001'
).replace(/\/$/, '');

export class ApiError extends Error {
  readonly statusCode: number;
  readonly error: string;
  readonly details?: string | string[];

  constructor(
    statusCode: number,
    message: string,
    error = 'API Error',
    details?: string | string[],
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.error = error;
    this.details = details;
  }
}

let refreshInFlight: Promise<AuthSessionResponse | null> | null = null;

async function parseApiError(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as {
      statusCode?: number;
      error?: string;
      message?: string | string[];
    };
    const msg = Array.isArray(body.message)
      ? (body.message[0] ?? 'Request failed')
      : (body.message ?? `Request failed (${response.status})`);
    return new ApiError(
      body.statusCode ?? response.status,
      msg,
      body.error ?? 'Error',
      body.message,
    );
  } catch {
    return new ApiError(response.status, `Request failed (${response.status})`);
  }
}

/**
 * Single-flight refresh helper.
 * Deduplicates concurrent refresh attempts (including React StrictMode double-mount or parallel 401 retries)
 * so refresh token rotation never triggers false reuse detection.
 */
export async function refreshSessionSingleFlight(): Promise<AuthSessionResponse | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Requested-With': 'CodeCrush',
        },
        body: JSON.stringify({}),
      });

      if (!response.ok) {
        useAuthStore.getState().clearSession();
        return null;
      }

      const session = (await response.json()) as AuthSessionResponse;
      useAuthStore.getState().setSession(session);
      return session;
    } catch {
      useAuthStore.getState().clearSession();
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export async function restoreSessionOnBoot(): Promise<AuthSessionResponse | null> {
  const store = useAuthStore.getState();
  if (store.status === 'authenticated' && store.accessToken) {
    return {
      accessToken: store.accessToken,
      user: store.user!,
    };
  }
  store.setLoading();
  return refreshSessionSingleFlight();
}

export interface ApiRequestOptions extends RequestInit {
  skipAuth?: boolean;
  skipAuthRefresh?: boolean;
}

async function performRequestWithRefresh(
  path: string,
  options: ApiRequestOptions = {},
  defaultAccept = 'application/json',
): Promise<Response> {
  const { skipAuth = false, skipAuthRefresh = false, headers, ...rest } = options;

  const buildHeaders = (tokenOverride?: string | null): Headers => {
    const resolved = new Headers(headers);
    if (!resolved.has('Accept')) {
      resolved.set('Accept', defaultAccept);
    }
    const isFormData = typeof FormData !== 'undefined' && rest.body instanceof FormData;
    if (!isFormData && rest.body !== undefined && !resolved.has('Content-Type')) {
      resolved.set('Content-Type', 'application/json');
    }
    const token = tokenOverride ?? useAuthStore.getState().accessToken;
    if (!skipAuth && token) {
      resolved.set('Authorization', `Bearer ${token}`);
    }
    return resolved;
  };

  let response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    credentials: 'include',
    headers: buildHeaders(),
  });

  if (response.status === 401 && !skipAuth && !skipAuthRefresh) {
    const refreshed = await refreshSessionSingleFlight();
    if (refreshed) {
      response = await fetch(`${API_BASE_URL}${path}`, {
        ...rest,
        credentials: 'include',
        headers: buildHeaders(refreshed.accessToken),
      });
    }
  }

  if (!response.ok) {
    throw await parseApiError(response);
  }

  return response;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const response = await performRequestWithRefresh(path, options, 'application/json');
  return (await response.json()) as T;
}

export async function apiTextRequest(
  path: string,
  options: ApiRequestOptions = {},
): Promise<string> {
  const response = await performRequestWithRefresh(path, options, 'text/csv, application/json');
  return response.text();
}

export function resolveApiAssetUrl(relativeOrFullUrl: string | null | undefined): string | null {
  if (!relativeOrFullUrl) return null;
  if (/^https?:\/\//i.test(relativeOrFullUrl)) return relativeOrFullUrl;
  return `${API_BASE_URL}${relativeOrFullUrl.startsWith('/') ? '' : '/'}${relativeOrFullUrl}`;
}
