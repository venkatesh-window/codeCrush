import { pairWithCode } from '../popup/apiClient';
import {
  getOrCreateInstallationId,
  loadApiBaseUrl,
  loadStoredSession,
  saveApiBaseUrl,
} from '../popup/storage';

const ALLOWED_WEB_ORIGIN_PATTERNS = [
  /^https:\/\/codecrushsaga\.vercel\.app$/i,
  /^http:\/\/localhost(:\d+)?$/i,
];

function isAllowedSenderOrigin(senderUrl?: string): boolean {
  if (!senderUrl) return false;
  try {
    const parsed = new URL(senderUrl);
    return ALLOWED_WEB_ORIGIN_PATTERNS.some((pattern) => pattern.test(parsed.origin));
  } catch {
    return false;
  }
}

interface ExtensionBridgeRequest {
  type?: string;
  pairingCode?: string;
  apiBaseUrl?: string;
  deviceName?: string;
}

async function handleBridgeRequest(
  message: ExtensionBridgeRequest,
): Promise<Record<string, unknown>> {
  if (message.type === 'CODECRUSH_PING') {
    const [session, installationId] = await Promise.all([
      loadStoredSession(),
      getOrCreateInstallationId(),
    ]);
    return {
      ok: true,
      installed: true,
      version: chrome.runtime.getManifest().version,
      installationId,
      paired: Boolean(session),
      username: session?.user.username ?? null,
    };
  }

  if (message.type === 'CODECRUSH_AUTO_PAIR') {
    const code =
      typeof message.pairingCode === 'string' ? message.pairingCode.trim().toUpperCase() : '';
    if (code.length < 6) {
      return { ok: false, error: 'Pairing code is invalid or too short.' };
    }

    const targetApiUrl =
      typeof message.apiBaseUrl === 'string' && message.apiBaseUrl.trim()
        ? await saveApiBaseUrl(message.apiBaseUrl)
        : await loadApiBaseUrl();

    const installationId = await getOrCreateInstallationId();
    const session = await pairWithCode(targetApiUrl, {
      pairingCode: code,
      installationId,
      deviceName:
        typeof message.deviceName === 'string' && message.deviceName.trim()
          ? message.deviceName.trim().slice(0, 80)
          : 'Chrome Browser',
    });

    return {
      ok: true,
      paired: true,
      installationId: session.installationId,
      username: session.user.username,
    };
  }

  return { ok: false, error: 'Unsupported CodeCrush bridge command.' };
}

chrome.runtime.onInstalled.addListener(() => {
  void getOrCreateInstallationId();
});

chrome.runtime.onStartup.addListener(() => {
  void getOrCreateInstallationId();
});

chrome.runtime.onMessage.addListener((message: ExtensionBridgeRequest, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id && !isAllowedSenderOrigin(sender.url)) {
    sendResponse({ ok: false, error: 'Unauthorized extension message origin.' });
    return false;
  }

  if (!message || (message.type !== 'CODECRUSH_PING' && message.type !== 'CODECRUSH_AUTO_PAIR')) {
    return false;
  }

  void handleBridgeRequest(message)
    .then((res) => sendResponse(res))
    .catch((err) =>
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to complete extension request.',
      }),
    );
  return true;
});

chrome.runtime.onMessageExternal.addListener(
  (message: ExtensionBridgeRequest, sender, sendResponse) => {
    if (!isAllowedSenderOrigin(sender.url)) {
      sendResponse({ ok: false, error: 'Unauthorized external sender origin.' });
      return false;
    }

    if (!message || (message.type !== 'CODECRUSH_PING' && message.type !== 'CODECRUSH_AUTO_PAIR')) {
      return false;
    }

    void handleBridgeRequest(message)
      .then((res) => sendResponse(res))
      .catch((err) =>
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to pair extension.',
        }),
      );
    return true;
  },
);
