import type { ExtensionUserSummary } from '@codecrush/shared';

export const ALLOW_CUSTOM_API_URL = import.meta.env.VITE_EXTENSION_ALLOW_CUSTOM_API !== 'false';

export const DEFAULT_API_BASE_URL = ALLOW_CUSTOM_API_URL
  ? (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api/v1').trim()
  : (import.meta.env.VITE_API_BASE_URL || '').trim();

const INSTALLATION_ID_KEY = 'codecrush.extension.installationId';
const SESSION_STORAGE_KEY = 'codecrush.extension.session';
const API_BASE_URL_KEY = 'codecrush.extension.apiBaseUrl';

export interface StoredExtensionSession {
  accessToken: string;
  refreshToken: string;
  installationId: string;
  expiresAt: string;
  user: ExtensionUserSummary;
}

export interface StorageBackend {
  get(keys: string | string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}

interface ChromeLocalStorageLike {
  storage?: {
    local?: StorageBackend;
  };
}

function getChromeLocalStorage(): StorageBackend | undefined {
  const maybeChrome = (globalThis as { chrome?: ChromeLocalStorageLike }).chrome;
  return maybeChrome?.storage?.local;
}

export function getExtensionStorage(): StorageBackend {
  const local = getChromeLocalStorage();
  if (local) {
    return {
      get: (keys) => local.get(keys),
      set: (items) => local.set(items),
      remove: (keys) => local.remove(keys),
    };
  }

  const memory = new Map<string, unknown>();
  return {
    async get(keys) {
      const keyList = Array.isArray(keys) ? keys : [keys];
      const out: Record<string, unknown> = {};
      for (const k of keyList) {
        if (memory.has(k)) {
          out[k] = memory.get(k);
        }
      }
      return out;
    },
    async set(items) {
      for (const [k, v] of Object.entries(items)) {
        memory.set(k, v);
      }
    },
    async remove(keys) {
      const keyList = Array.isArray(keys) ? keys : [keys];
      for (const k of keyList) {
        memory.delete(k);
      }
    },
  };
}

export function normalizeApiBaseUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (
      parsed.protocol !== 'https:' &&
      !(ALLOW_CUSTOM_API_URL && parsed.protocol === 'http:' && isLocalHost)
    ) {
      return null;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export async function getOrCreateInstallationId(
  storage: StorageBackend = getExtensionStorage(),
): Promise<string> {
  const existing = await storage.get(INSTALLATION_ID_KEY);
  const current = existing[INSTALLATION_ID_KEY];
  if (typeof current === 'string' && current.length >= 8) {
    return current;
  }

  const nextId = `ext-${crypto.randomUUID()}`;
  await storage.set({ [INSTALLATION_ID_KEY]: nextId });
  return nextId;
}

export async function loadStoredSession(
  storage: StorageBackend = getExtensionStorage(),
): Promise<StoredExtensionSession | null> {
  const data = await storage.get(SESSION_STORAGE_KEY);
  const candidate = data[SESSION_STORAGE_KEY];
  if (!candidate || typeof candidate !== 'object') {
    return null;
  }
  const session = candidate as Partial<StoredExtensionSession>;
  if (
    typeof session.accessToken !== 'string' ||
    typeof session.refreshToken !== 'string' ||
    typeof session.installationId !== 'string' ||
    !session.user
  ) {
    return null;
  }
  return session as StoredExtensionSession;
}

export async function saveStoredSession(
  session: StoredExtensionSession,
  storage: StorageBackend = getExtensionStorage(),
): Promise<void> {
  await storage.set({ [SESSION_STORAGE_KEY]: session });
}

export async function clearStoredSession(
  storage: StorageBackend = getExtensionStorage(),
): Promise<void> {
  await storage.remove(SESSION_STORAGE_KEY);
}

export async function loadApiBaseUrl(
  storage: StorageBackend = getExtensionStorage(),
): Promise<string> {
  if (!ALLOW_CUSTOM_API_URL) {
    return DEFAULT_API_BASE_URL;
  }
  const data = await storage.get(API_BASE_URL_KEY);
  const value = data[API_BASE_URL_KEY];
  if (typeof value === 'string') {
    const normalized = normalizeApiBaseUrl(value);
    if (normalized) {
      return normalized;
    }
  }
  return DEFAULT_API_BASE_URL;
}

export async function saveApiBaseUrl(
  rawUrl: string,
  storage: StorageBackend = getExtensionStorage(),
): Promise<string> {
  if (!ALLOW_CUSTOM_API_URL) {
    return DEFAULT_API_BASE_URL;
  }
  const normalized = normalizeApiBaseUrl(rawUrl);
  if (!normalized) {
    throw new Error('Server URL must be HTTPS (or http://localhost in development mode).');
  }
  await storage.set({ [API_BASE_URL_KEY]: normalized });
  return normalized;
}
