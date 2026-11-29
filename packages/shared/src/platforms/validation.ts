import { Platform } from '../enums';

const LEETCODE_USERNAME_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{1,29}$/;
const CODEFORCES_HANDLE_REGEX = /^[A-Za-z0-9_.-]{3,24}$/;

export function normalizePlatformUsername(platform: Platform, rawUsername: string): string {
  const trimmed = rawUsername.trim();
  if (platform === Platform.LEETCODE || platform === Platform.CODEFORCES) {
    return trimmed.toLowerCase();
  }
  return trimmed.toLowerCase();
}

export function validateLeetCodeUsername(rawUsername: string): string | null {
  const trimmed = rawUsername.trim();
  if (!trimmed) {
    return 'LeetCode username is required';
  }
  if (/https?:\/\//i.test(trimmed) || trimmed.includes('/')) {
    return 'Enter your LeetCode username only, not a full profile URL';
  }
  if (!LEETCODE_USERNAME_REGEX.test(trimmed)) {
    return 'LeetCode username must be 2 to 30 characters (letters, numbers, underscore, or hyphen)';
  }
  return null;
}

export function validateCodeforcesHandle(rawHandle: string): string | null {
  const trimmed = rawHandle.trim();
  if (!trimmed) {
    return 'Codeforces handle is required';
  }
  if (/https?:\/\//i.test(trimmed) || trimmed.includes('/')) {
    return 'Enter your Codeforces handle only, not a full profile URL';
  }
  if (!CODEFORCES_HANDLE_REGEX.test(trimmed)) {
    return 'Codeforces handle must be 3 to 24 characters (letters, numbers, underscore, dot, or hyphen)';
  }
  return null;
}

export function buildPlatformProfileUrl(platform: Platform, username: string): string {
  const encoded = encodeURIComponent(username.trim());
  if (platform === Platform.LEETCODE) {
    return `https://leetcode.com/u/${encoded}/`;
  }
  return `https://codeforces.com/profile/${encoded}`;
}

const LEETCODE_SLUG_SEGMENT_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function extractLeetCodeSlugFromUrl(rawUrl: string): { slug: string } | { error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { error: 'Active tab URL is empty.' };
  }
  if (/\s/.test(trimmed)) {
    return { error: 'URL cannot contain spaces.' };
  }

  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//.exec(trimmed);
  if (!schemeMatch || schemeMatch[1]!.toLowerCase() !== 'https') {
    return { error: 'Only HTTPS LeetCode problem URLs are supported.' };
  }

  const remainder = trimmed.slice(schemeMatch[0].length);
  const pathStart = remainder.search(/[/?#]/);
  const authority = pathStart === -1 ? remainder : remainder.slice(0, pathStart);
  if (!authority || authority.includes('@') || authority.includes(':')) {
    return { error: 'Unsupported LeetCode URL authority.' };
  }

  const host = authority.toLowerCase();
  if (host !== 'leetcode.com' && host !== 'www.leetcode.com') {
    return { error: 'Current tab is not on leetcode.com.' };
  }

  const rawPathAndQuery = pathStart === -1 ? '/' : remainder.slice(pathStart);
  const pathOnly = rawPathAndQuery.split(/[?#]/)[0] ?? '/';
  const normalizedPath = pathOnly.replace(/\/+$/, '') || '/';

  const parts = normalizedPath.split('/').filter(Boolean);
  if (parts.length < 2 || parts[0]?.toLowerCase() !== 'problems') {
    return { error: 'Open a LeetCode /problems/<slug>/ page to match a challenge.' };
  }

  const candidateSlug = parts[1]!.toLowerCase();
  if (!LEETCODE_SLUG_SEGMENT_REGEX.test(candidateSlug)) {
    return { error: 'Malformed LeetCode problem slug in URL.' };
  }

  return { slug: candidateSlug };
}
