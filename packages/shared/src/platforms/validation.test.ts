import { describe, expect, it } from 'vitest';
import {
  Platform,
  buildPlatformProfileUrl,
  extractLeetCodeSlugFromUrl,
  normalizePlatformUsername,
  validateCodeforcesHandle,
  validateLeetCodeUsername,
} from '../index';

describe('Phase 4 platform username validation and URL helpers', () => {
  it('validates and normalizes LeetCode usernames cleanly', () => {
    expect(validateLeetCodeUsername('ada_codes-99')).toBeNull();
    expect(validateLeetCodeUsername('https://leetcode.com/u/ada/')).not.toBeNull();
    expect(validateLeetCodeUsername('a')).not.toBeNull();
    expect(validateLeetCodeUsername('bad user')).not.toBeNull();
    expect(normalizePlatformUsername(Platform.LEETCODE, '  Ada_Codes ')).toBe('ada_codes');
    expect(buildPlatformProfileUrl(Platform.LEETCODE, 'Ada_Codes')).toBe(
      'https://leetcode.com/u/Ada_Codes/',
    );
  });

  it('validates and normalizes Codeforces handles cleanly', () => {
    expect(validateCodeforcesHandle('tourist')).toBeNull();
    expect(validateCodeforcesHandle('Benq.2026')).toBeNull();
    expect(validateCodeforcesHandle('ab')).not.toBeNull();
    expect(validateCodeforcesHandle('https://codeforces.com/profile/tourist')).not.toBeNull();
    expect(normalizePlatformUsername(Platform.CODEFORCES, '  Tourist ')).toBe('tourist');
    expect(buildPlatformProfileUrl(Platform.CODEFORCES, 'tourist')).toBe(
      'https://codeforces.com/profile/tourist',
    );
  });
});

describe('Phase 5 LeetCode URL slug parser', () => {
  it('extracts normalized problem slug from valid HTTPS LeetCode URLs', () => {
    expect(extractLeetCodeSlugFromUrl('https://leetcode.com/problems/two-sum/')).toEqual({
      slug: 'two-sum',
    });
    expect(
      extractLeetCodeSlugFromUrl(
        'https://www.leetcode.com/problems/Valid-Parentheses/submissions/123/',
      ),
    ).toEqual({
      slug: 'valid-parentheses',
    });
    expect(
      extractLeetCodeSlugFromUrl(
        'https://leetcode.com/problems/merge-intervals/description/?envType=daily',
      ),
    ).toEqual({
      slug: 'merge-intervals',
    });
  });

  it('rejects non-HTTPS, spoofed hosts, non-problem paths, and malformed URLs', () => {
    expect('error' in extractLeetCodeSlugFromUrl('http://leetcode.com/problems/two-sum/')).toBe(
      true,
    );
    expect(
      'error' in extractLeetCodeSlugFromUrl('https://evil.com/leetcode.com/problems/two-sum/'),
    ).toBe(true);
    expect(
      'error' in extractLeetCodeSlugFromUrl('https://leetcode.com.attacker.io/problems/two-sum/'),
    ).toBe(true);
    expect(
      'error' in extractLeetCodeSlugFromUrl('https://user@leetcode.com/problems/two-sum/'),
    ).toBe(true);
    expect('error' in extractLeetCodeSlugFromUrl('https://leetcode.com/explore/')).toBe(true);
    expect('error' in extractLeetCodeSlugFromUrl('https://leetcode.com/problems/')).toBe(true);
    expect('error' in extractLeetCodeSlugFromUrl('https://leetcode.com/problems/bad_slug!')).toBe(
      true,
    );
    expect('error' in extractLeetCodeSlugFromUrl('chrome://extensions')).toBe(true);
  });
});
