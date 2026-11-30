/**
 * Standalone MV3 content script strictly scoped to CodeCrush web origins.
 * Never runs on LeetCode, Codeforces, or any third-party site.
 */
(() => {
  const WEB_SOURCE = 'codecrush-web';
  const EXT_SOURCE = 'codecrush-ext';

  window.addEventListener('message', (event) => {
    if (
      event.source !== window ||
      event.origin !== window.location.origin ||
      !event.data ||
      typeof event.data !== 'object'
    ) {
      return;
    }

    const msg = event.data as {
      source?: unknown;
      requestId?: unknown;
      type?: unknown;
      pairingCode?: unknown;
      apiBaseUrl?: unknown;
      deviceName?: unknown;
    };

    if (msg.source !== WEB_SOURCE || typeof msg.requestId !== 'string') {
      return;
    }

    if (msg.type === 'CODECRUSH_EXT_PING') {
      chrome.runtime.sendMessage({ type: 'CODECRUSH_PING' }, (response) => {
        const lastError = chrome.runtime.lastError;
        window.postMessage(
          {
            source: EXT_SOURCE,
            requestId: msg.requestId,
            ok: !lastError && Boolean(response?.ok),
            data: response ?? null,
            error: lastError?.message ?? response?.error ?? null,
          },
          window.location.origin,
        );
      });
      return;
    }

    if (msg.type === 'CODECRUSH_EXT_AUTO_PAIR' && typeof msg.pairingCode === 'string') {
      chrome.runtime.sendMessage(
        {
          type: 'CODECRUSH_AUTO_PAIR',
          pairingCode: msg.pairingCode,
          apiBaseUrl: typeof msg.apiBaseUrl === 'string' ? msg.apiBaseUrl : undefined,
          deviceName: typeof msg.deviceName === 'string' ? msg.deviceName : undefined,
        },
        (response) => {
          const lastError = chrome.runtime.lastError;
          window.postMessage(
            {
              source: EXT_SOURCE,
              requestId: msg.requestId,
              ok: !lastError && Boolean(response?.ok),
              data: response ?? null,
              error: lastError?.message ?? response?.error ?? null,
            },
            window.location.origin,
          );
        },
      );
    }
  });
})();
