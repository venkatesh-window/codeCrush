import { Platform } from '../enums';

const LEETCODE_KEY_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CODEFORCES_KEY_REGEX = /^\d+:[A-Za-z][A-Za-z0-9]*$/;

export function normalizeTopicName(rawName: string): string {
  return rawName.trim().replace(/\s+/g, ' ');
}

export function normalizeTopicSlug(rawName: string): string {
  return rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeExternalProblemKey(platform: Platform, rawKey: string): string {
  const trimmed = rawKey.trim();
  if (platform === Platform.LEETCODE) {
    return trimmed.toLowerCase();
  }
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0) {
    const contestId = trimmed.slice(0, colonIdx).trim();
    const indexPart = trimmed
      .slice(colonIdx + 1)
      .trim()
      .toUpperCase();
    return `${contestId}:${indexPart}`;
  }
  return trimmed;
}

export function isValidLeetCodeKey(key: string): boolean {
  return LEETCODE_KEY_REGEX.test(key.trim());
}

export function isValidCodeforcesKey(key: string): boolean {
  return CODEFORCES_KEY_REGEX.test(key.trim());
}

export function validateExternalProblemKey(platform: Platform, rawKey: string): string | null {
  const normalized = normalizeExternalProblemKey(platform, rawKey);
  if (!normalized) {
    return 'External problem key is required';
  }
  if (platform === Platform.LEETCODE) {
    if (!isValidLeetCodeKey(normalized)) {
      return 'LeetCode key must be a lowercase slug such as "two-sum"';
    }
    return null;
  }
  if (!isValidCodeforcesKey(normalized)) {
    return 'Codeforces key must match "<contestId>:<index>" such as "4:A"';
  }
  return null;
}

export function validatePlatformProblemUrl(platform: Platform, rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return 'Problem URL is required';
  }

  if (/\s/.test(trimmed)) {
    return 'Problem URL must not contain spaces';
  }

  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//.exec(trimmed);
  if (!schemeMatch) {
    return 'Problem URL must be a valid URL';
  }

  if (schemeMatch[1]!.toLowerCase() !== 'https') {
    return 'Problem URL must use https://';
  }

  const remainder = trimmed.slice(schemeMatch[0].length);
  const slashIndex = remainder.search(/[/?#]/);
  const authority = (slashIndex === -1 ? remainder : remainder.slice(0, slashIndex)).toLowerCase();
  const pathPart = slashIndex === -1 ? '' : remainder.slice(slashIndex);

  const host = authority.split('@').pop()?.split(':')[0] ?? '';

  if (platform === Platform.LEETCODE) {
    if (host !== 'leetcode.com' && host !== 'www.leetcode.com') {
      return 'LeetCode URL must point to leetcode.com';
    }
    if (!pathPart.startsWith('/problems/') && pathPart.length <= 1) {
      return 'LeetCode URL must include the problem path';
    }
    if (!pathPart || pathPart === '/') {
      return 'LeetCode URL must include the problem path';
    }
    return null;
  }

  if (host !== 'codeforces.com' && host !== 'www.codeforces.com') {
    return 'Codeforces URL must point to codeforces.com';
  }
  if (!pathPart || pathPart === '/') {
    return 'Codeforces URL must include the problem path';
  }
  return null;
}
