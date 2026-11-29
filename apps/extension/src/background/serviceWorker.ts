const INSTALLATION_ID_STORAGE_KEY = 'codecrush.extension.installationId';

async function ensureInstallationId(): Promise<string> {
  const existing = await chrome.storage.local.get(INSTALLATION_ID_STORAGE_KEY);
  const current = existing[INSTALLATION_ID_STORAGE_KEY];
  if (typeof current === 'string' && current.length >= 8) {
    return current;
  }

  const nextId = `ext-${crypto.randomUUID()}`;
  await chrome.storage.local.set({ [INSTALLATION_ID_STORAGE_KEY]: nextId });
  return nextId;
}

chrome.runtime.onInstalled.addListener(() => {
  void ensureInstallationId();
});

chrome.runtime.onStartup.addListener(() => {
  void ensureInstallationId();
});
