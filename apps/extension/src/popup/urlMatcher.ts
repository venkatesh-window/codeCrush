import { extractLeetCodeSlugFromUrl, type ExtensionActiveChallenge } from '@codecrush/shared';

export interface ActiveTabChallengeMatch {
  isHttpsLeetCodeProblem: boolean;
  slug: string | null;
  reason: string | null;
  matchingChallenge: ExtensionActiveChallenge | null;
}

export function detectLeetCodeChallengeFromTabUrl(
  tabUrl: string | undefined,
  activeChallenges: readonly ExtensionActiveChallenge[],
): ActiveTabChallengeMatch {
  if (!tabUrl || !tabUrl.trim()) {
    return {
      isHttpsLeetCodeProblem: false,
      slug: null,
      reason:
        'Open a LeetCode problem page (leetcode.com/problems/<slug>/) in this tab to confirm it.',
      matchingChallenge: null,
    };
  }

  const parsed = extractLeetCodeSlugFromUrl(tabUrl);
  if ('error' in parsed) {
    return {
      isHttpsLeetCodeProblem: false,
      slug: null,
      reason: parsed.error,
      matchingChallenge: null,
    };
  }

  const matchingChallenge =
    activeChallenges.find(
      (challenge) => challenge.externalProblemKey.toLowerCase() === parsed.slug,
    ) ?? null;

  return {
    isHttpsLeetCodeProblem: true,
    slug: parsed.slug,
    reason: matchingChallenge
      ? null
      : `No active CodeCrush challenge launch found for "${parsed.slug}". Launch this problem from CodeCrush first.`,
    matchingChallenge,
  };
}
