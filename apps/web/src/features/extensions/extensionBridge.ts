import { API_BASE_URL } from '@/lib/apiClient';

const WEB_SOURCE = 'codecrush-web';
const EXT_SOURCE = 'codecrush-ext';
const CHROME_EXT_ID_REGEX = /^[a-p]{32}$/i;

interface ChromeRuntimeLike {
  runtime?: {
    sendMessage?: (
      extensionId: string,
      message: unknown,
      callback: (response: unknown) => void,
    ) => void;
    lastError?: { message?: string };
  };
}

export interface ExtensionBridgePingResult {
  detected: boolean;
  paired?: boolean;
  username?: string | null;
  version?: string | null;
  transport?: 'external' | 'content';
}

export interface ExtensionAutoPairResult {
  ok: boolean;
  username?: string | null;
  error?: string;
}

function getHttpsEnvUrl(envKey: string): string | null {
  const raw = ((import.meta.env[envKey] as string | undefined) ?? '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Ignore malformed store URL values.
  }
  return null;
}

export function getChromeWebStoreUrl(): string | null {
  return getHttpsEnvUrl('VITE_CHROME_WEB_STORE_URL');
}

export function getEdgeAddonsStoreUrl(): string | null {
  return getHttpsEnvUrl('VITE_EDGE_ADDONS_URL');
}

export function extractChromeExtensionId(): string | null {
  const explicitId = (
    (import.meta.env['VITE_CHROME_EXTENSION_ID'] as string | undefined) ?? ''
  ).trim();
  if (CHROME_EXT_ID_REGEX.test(explicitId)) {
    return explicitId.toLowerCase();
  }

  const storeUrl = getChromeWebStoreUrl();
  if (!storeUrl) return null;

  const segments = new URL(storeUrl).pathname.split('/').filter(Boolean);
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const seg = segments[i]!;
    if (CHROME_EXT_ID_REGEX.test(seg)) {
      return seg.toLowerCase();
    }
  }
  return null;
}

export function getExtensionApiBaseUrl(): string {
  if (API_BASE_URL.startsWith('https://') || API_BASE_URL.startsWith('http://')) {
    return `${API_BASE_URL}/api/v1`;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/api/v1`;
  }
  return 'http://localhost:3001/api/v1';
}

function sendViaExternalRuntime(
  extensionId: string,
  payload: Record<string, unknown>,
  timeoutMs: number,
): Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string } | null> {
  const chromeLike = (globalThis as { chrome?: ChromeRuntimeLike }).chrome;
  const sendMessage = chromeLike?.runtime?.sendMessage;
  if (typeof sendMessage !== 'function') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    try {
      sendMessage(extensionId, payload, (response) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);

        const lastErr = chromeLike?.runtime?.lastError?.message;
        if (lastErr || !response || typeof response !== 'object') {
          resolve(null);
          return;
        }
        const record = response as Record<string, unknown>;
        resolve({
          ok: Boolean(record.ok),
          data: record,
          error: typeof record.error === 'string' ? record.error : undefined,
        });
      });
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    }
  });
}

function sendViaWindowBridge(
  type: 'CODECRUSH_EXT_PING' | 'CODECRUSH_EXT_AUTO_PAIR',
  payload: Record<string, unknown>,
  timeoutMs: number,
): Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string } | null> {
  if (typeof window === 'undefined' || !window.postMessage) {
    return Promise.resolve(null);
  }

  const requestId = `cc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

  return new Promise((resolve) => {
    let settled = false;

    const cleanup = () => {
      window.removeEventListener('message', handleMessage);
      window.clearTimeout(timer);
    };

    const handleMessage = (event: MessageEvent) => {
      if (
        (event.source && event.source !== window) ||
        (event.origin && window.location.origin && event.origin !== window.location.origin) ||
        !event.data ||
        typeof event.data !== 'object'
      ) {
        return;
      }
      const msg = event.data as {
        source?: unknown;
        requestId?: unknown;
        ok?: unknown;
        data?: unknown;
        error?: unknown;
      };
      if (msg.source !== EXT_SOURCE || msg.requestId !== requestId) {
        return;
      }
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        ok: Boolean(msg.ok),
        data:
          msg.data && typeof msg.data === 'object'
            ? (msg.data as Record<string, unknown>)
            : undefined,
        error: typeof msg.error === 'string' ? msg.error : undefined,
      });
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(null);
    }, timeoutMs);

    window.addEventListener('message', handleMessage);
    window.postMessage(
      {
        source: WEB_SOURCE,
        type,
        requestId,
        ...payload,
      },
      window.location.origin,
    );
  });
}

export async function probeExtensionBridge(timeoutMs = 180): Promise<ExtensionBridgePingResult> {
  const extensionId = extractChromeExtensionId();
  if (extensionId) {
    const extRes = await sendViaExternalRuntime(extensionId, { type: 'CODECRUSH_PING' }, timeoutMs);
    if (extRes?.ok) {
      return {
        detected: true,
        paired: Boolean(extRes.data?.paired),
        username: typeof extRes.data?.username === 'string' ? extRes.data.username : null,
        version: typeof extRes.data?.version === 'string' ? extRes.data.version : null,
        transport: 'external',
      };
    }
  }

  const bridgeRes = await sendViaWindowBridge('CODECRUSH_EXT_PING', {}, timeoutMs);
  if (bridgeRes?.ok) {
    return {
      detected: true,
      paired: Boolean(bridgeRes.data?.paired),
      username: typeof bridgeRes.data?.username === 'string' ? bridgeRes.data.username : null,
      version: typeof bridgeRes.data?.version === 'string' ? bridgeRes.data.version : null,
      transport: 'content',
    };
  }

  return { detected: false };
}

export async function sendAutoPairToExtension(params: {
  pairingCode: string;
  apiBaseUrl?: string;
  timeoutMs?: number;
}): Promise<ExtensionAutoPairResult> {
  const apiBaseUrl = params.apiBaseUrl ?? getExtensionApiBaseUrl();
  const payload = {
    pairingCode: params.pairingCode,
    apiBaseUrl,
    deviceName: 'Chrome Browser',
  };
  const timeoutMs = params.timeoutMs ?? 2500;

  const extensionId = extractChromeExtensionId();
  if (extensionId) {
    const extRes = await sendViaExternalRuntime(
      extensionId,
      { type: 'CODECRUSH_AUTO_PAIR', ...payload },
      timeoutMs,
    );
    if (extRes) {
      if (extRes.ok) {
        return {
          ok: true,
          username: typeof extRes.data?.username === 'string' ? extRes.data.username : null,
        };
      }
      return {
        ok: false,
        error: extRes.error ?? 'Extension rejected automatic pairing.',
      };
    }
  }

  const bridgeRes = await sendViaWindowBridge('CODECRUSH_EXT_AUTO_PAIR', payload, timeoutMs);
  if (bridgeRes) {
    if (bridgeRes.ok) {
      return {
        ok: true,
        username: typeof bridgeRes.data?.username === 'string' ? bridgeRes.data.username : null,
      };
    }
    return {
      ok: false,
      error: bridgeRes.error ?? 'Extension rejected automatic pairing.',
    };
  }

  return {
    ok: false,
    error: 'Extension bridge was not detected on this tab.',
  };
}
