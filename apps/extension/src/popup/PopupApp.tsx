import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  Link2,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { ExtensionActiveChallenge, ProblemCompletionSummary } from '@codecrush/shared';
import {
  ExtensionApiError,
  confirmLeetCodeChallenge,
  disconnectExtension,
  fetchActiveLeetCodeChallenges,
  fetchExtensionStatus,
  fetchRecentLeetCodeCompletions,
  pairWithCode,
} from './apiClient';
import {
  ALLOW_CUSTOM_API_URL,
  getOrCreateInstallationId,
  loadApiBaseUrl,
  loadStoredSession,
  saveApiBaseUrl,
  saveStoredSession,
  type StorageBackend,
  type StoredExtensionSession,
} from './storage';
import { detectLeetCodeChallengeFromTabUrl } from './urlMatcher';

interface ChromeTabsLike {
  tabs?: {
    query: (queryInfo: {
      active: boolean;
      currentWindow: boolean;
    }) => Promise<Array<{ url?: string }>>;
  };
}

async function defaultReadActiveTabUrl(): Promise<string | undefined> {
  const maybeChrome = (globalThis as { chrome?: ChromeTabsLike }).chrome;
  if (!maybeChrome?.tabs?.query) {
    return undefined;
  }
  const tabs = await maybeChrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0]?.url;
}

export interface PopupAppProps {
  storage?: StorageBackend;
  readActiveTabUrl?: () => Promise<string | undefined>;
}

export function PopupApp({ storage, readActiveTabUrl = defaultReadActiveTabUrl }: PopupAppProps) {
  const [loading, setLoading] = useState(true);
  const [apiBaseUrl, setApiBaseUrl] = useState('');
  const [apiUrlInput, setApiUrlInput] = useState('');
  const [showServerConfig, setShowServerConfig] = useState(false);

  const [session, setSession] = useState<StoredExtensionSession | null>(null);
  const [pairingCodeInput, setPairingCodeInput] = useState('');
  const [pairingBusy, setPairingBusy] = useState(false);

  const [activeTabUrl, setActiveTabUrl] = useState<string | undefined>(undefined);
  const [challenges, setChallenges] = useState<ExtensionActiveChallenge[]>([]);
  const [recentCompletions, setRecentCompletions] = useState<ProblemCompletionSummary[]>([]);

  const [refreshing, setRefreshing] = useState(false);
  const [confirmingLaunchId, setConfirmingLaunchId] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const tabMatch = useMemo(
    () => detectLeetCodeChallengeFromTabUrl(activeTabUrl, challenges),
    [activeTabUrl, challenges],
  );

  const refreshConnectedData = useCallback(
    async (baseUrl: string, currentSession: StoredExtensionSession) => {
      setRefreshing(true);
      setErrorMessage(null);
      try {
        const currentTabUrl = await readActiveTabUrl();
        setActiveTabUrl(currentTabUrl);

        const [statusRes, challengesRes, recentRes] = await Promise.all([
          fetchExtensionStatus(baseUrl, storage),
          fetchActiveLeetCodeChallenges(baseUrl, currentTabUrl, storage),
          fetchRecentLeetCodeCompletions(baseUrl, storage),
        ]);

        if (statusRes.user) {
          const updatedSession: StoredExtensionSession = {
            ...currentSession,
            user: statusRes.user,
          };
          setSession(updatedSession);
          await saveStoredSession(updatedSession, storage);
        }

        setChallenges(challengesRes.challenges);
        setRecentCompletions(recentRes);
      } catch (err) {
        if (err instanceof ExtensionApiError && err.status === 401) {
          setSession(null);
          setChallenges([]);
          setRecentCompletions([]);
        }
        setErrorMessage(err instanceof Error ? err.message : 'Unable to refresh CodeCrush status.');
      } finally {
        setRefreshing(false);
      }
    },
    [readActiveTabUrl, storage],
  );

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [resolvedUrl, storedSession, tabUrl] = await Promise.all([
          loadApiBaseUrl(storage),
          loadStoredSession(storage),
          readActiveTabUrl(),
        ]);
        if (!active) return;
        setApiBaseUrl(resolvedUrl);
        setApiUrlInput(resolvedUrl);
        setActiveTabUrl(tabUrl);
        setSession(storedSession);
        if (storedSession) {
          await refreshConnectedData(resolvedUrl, storedSession);
        }
      } catch (err) {
        if (active) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Failed to initialize CodeCrush extension.',
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [readActiveTabUrl, refreshConnectedData, storage]);

  async function handlePairSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setNoticeMessage(null);

    const code = pairingCodeInput.trim().toUpperCase();
    if (code.length < 6) {
      setErrorMessage('Enter the pairing code generated on your CodeCrush Settings page.');
      return;
    }

    setPairingBusy(true);
    try {
      const targetApiUrl = showServerConfig
        ? await saveApiBaseUrl(apiUrlInput, storage)
        : apiBaseUrl || (await loadApiBaseUrl(storage));
      setApiBaseUrl(targetApiUrl);

      const installationId = await getOrCreateInstallationId(storage);
      const paired = await pairWithCode(
        targetApiUrl,
        {
          pairingCode: code,
          installationId,
          deviceName: 'Chrome Extension',
        },
        storage,
      );

      setSession(paired);
      setPairingCodeInput('');
      setNoticeMessage('Paired with CodeCrush.');
      await refreshConnectedData(targetApiUrl, paired);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Pairing failed. Check your code.');
    } finally {
      setPairingBusy(false);
    }
  }

  async function handleConfirmAccepted(challenge: ExtensionActiveChallenge) {
    if (!activeTabUrl || confirmingLaunchId || challenge.alreadyCompleted) {
      return;
    }

    setConfirmingLaunchId(challenge.launchId);
    setErrorMessage(null);
    setNoticeMessage(null);

    try {
      await confirmLeetCodeChallenge(
        apiBaseUrl,
        {
          launchId: challenge.launchId,
          externalProblemKey: challenge.externalProblemKey,
          tabUrl: activeTabUrl,
        },
        storage,
      );
      setNoticeMessage(
        `Recorded "${challenge.problemTitle}" as self-reported accepted (User Confirmed).`,
      );
      if (session) {
        await refreshConnectedData(apiBaseUrl, session);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Confirmation failed.');
    } finally {
      setConfirmingLaunchId(null);
    }
  }

  async function handleDisconnect() {
    setDisconnecting(true);
    setErrorMessage(null);
    setNoticeMessage(null);
    try {
      await disconnectExtension(apiBaseUrl, storage);
    } finally {
      setSession(null);
      setChallenges([]);
      setRecentCompletions([]);
      setDisconnecting(false);
      setNoticeMessage('Disconnected this browser installation from CodeCrush.');
    }
  }

  if (loading) {
    return (
      <main className="p-4 text-sm text-slate-600">
        <div className="rounded-xl border border-amber-200 bg-white p-4 shadow-sm">
          Loading CodeCrush Companion...
        </div>
      </main>
    );
  }

  const matched = tabMatch.matchingChallenge;

  return (
    <main className="min-h-[460px] space-y-3 bg-gradient-to-b from-amber-50 via-white to-rose-50/40 p-4 text-slate-900">
      <header className="flex items-center justify-between rounded-xl border border-amber-200/80 bg-white px-3.5 py-2.5 shadow-sm">
        <div>
          <h1 className="text-sm font-bold tracking-tight text-slate-900">CodeCrush Companion</h1>
          <p className="text-[11px] font-medium text-slate-500">
            Manual LeetCode Challenge Confirmation
          </p>
        </div>
        {session ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => session && void refreshConnectedData(apiBaseUrl, session)}
              disabled={refreshing}
              aria-label="Refresh challenges"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Sync
            </button>
            <button
              type="button"
              onClick={() => void handleDisconnect()}
              disabled={disconnecting}
              aria-label="Disconnect extension"
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}
      </header>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {noticeMessage ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{noticeMessage}</span>
        </div>
      ) : null}

      {!session ? (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-start gap-2.5">
            <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Connect your account</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Open CodeCrush Settings, choose Connect Chrome Extension, and paste the one-time
                pairing code below.
              </p>
            </div>
          </div>

          <form onSubmit={(event) => void handlePairSubmit(event)} className="space-y-3">
            <div>
              <label
                htmlFor="pairing-code"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Pairing Code
              </label>
              <input
                id="pairing-code"
                type="text"
                value={pairingCodeInput}
                onChange={(event) => setPairingCodeInput(event.target.value)}
                placeholder="CC-ABCD-1234"
                autoComplete="off"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono uppercase tracking-wider text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
              />
            </div>

            {ALLOW_CUSTOM_API_URL ? (
              <div>
                <button
                  type="button"
                  onClick={() => setShowServerConfig((prev) => !prev)}
                  className="text-xs font-medium text-slate-500 underline hover:text-slate-800"
                >
                  {showServerConfig ? 'Hide API server URL' : 'Change API server URL'}
                </button>
                {showServerConfig ? (
                  <div className="mt-2">
                    <label
                      htmlFor="api-base-url"
                      className="mb-1 block text-xs font-medium text-slate-700"
                    >
                      CodeCrush API URL
                    </label>
                    <input
                      id="api-base-url"
                      type="url"
                      value={apiUrlInput}
                      onChange={(event) => setApiUrlInput(event.target.value)}
                      placeholder="https://api.codecrush.example/api/v1"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={pairingBusy}
              className="w-full rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-amber-700 disabled:opacity-60"
            >
              {pairingBusy ? 'Pairing...' : 'Pair Extension'}
            </button>
          </form>

          <p className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] leading-relaxed text-slate-600">
            Privacy notice: CodeCrush Companion only reads the active tab URL when you open this
            popup and never inspects LeetCode cookies or page DOM.
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <div>
                  <p className="text-xs font-semibold text-slate-900">
                    {session.user.displayName || session.user.username}
                  </p>
                  <p className="text-[11px] text-slate-500">@{session.user.username}</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                <Link2 className="h-3 w-3 text-amber-600" />
                {session.user.leetcodeUsername
                  ? `LC: ${session.user.leetcodeUsername}`
                  : 'LeetCode optional'}
              </span>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Active Browser Tab
              </h2>
              {tabMatch.slug ? (
                <span className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-800">
                  {tabMatch.slug}
                </span>
              ) : null}
            </div>

            {matched ? (
              <div className="mt-2.5 space-y-2.5">
                <div>
                  <p className="text-sm font-bold text-slate-900">{matched.problemTitle}</p>
                  <p className="text-xs text-slate-600">
                    Level {matched.levelNumber}: {matched.worldName} ({matched.difficulty})
                  </p>
                </div>

                <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-2 text-[11px] text-amber-900">
                  Self-reported confirmation: only click after LeetCode accepts your submission.
                </div>

                {matched.alreadyCompleted ? (
                  <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    Confirmed (User Reported)
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={confirmingLaunchId === matched.launchId}
                    onClick={() => void handleConfirmAccepted(matched)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2.5 text-xs font-bold tracking-wide text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {confirmingLaunchId === matched.launchId ? 'CONFIRMING...' : 'I GOT ACCEPTED'}
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{tabMatch.reason}</p>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Active LeetCode Launches ({challenges.length})
            </h2>
            {challenges.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No active LeetCode challenge launches right now. Open a LeetCode problem from a
                CodeCrush level modal first.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {challenges.map((challenge) => (
                  <li
                    key={challenge.launchId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {challenge.problemTitle}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Level {challenge.levelNumber} |{' '}
                        {challenge.alreadyCompleted ? 'User Confirmed' : 'Active'}
                      </p>
                    </div>
                    <a
                      href={challenge.problemUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Open
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {recentCompletions.length > 0 ? (
            <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Recent Confirmations
              </h2>
              <ul className="mt-2 space-y-1.5">
                {recentCompletions.slice(0, 4).map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-xs text-slate-700"
                  >
                    <span className="truncate font-medium">{item.problemTitle}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-800">
                      <Clock className="h-2.5 w-2.5" />
                      User Confirmed
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </main>
  );
}
