import { describe, expect, it } from 'vitest';
import {
  CreateProblemSchema,
  Difficulty,
  Platform,
  analyzeLevelSlotWarnings,
  formatCsvRow,
  normalizeTopicSlug,
  sanitizeCsvCell,
  validateExternalProblemKey,
  validatePlatformProblemUrl,
} from '../index';

describe('Phase 3 problem validation and curation helpers', () => {
  it('validates LeetCode and Codeforces keys and URLs accurately', () => {
    expect(validateExternalProblemKey(Platform.LEETCODE, 'two-sum')).toBeNull();
    expect(validateExternalProblemKey(Platform.LEETCODE, 'Two Sum')).not.toBeNull();

    expect(validateExternalProblemKey(Platform.CODEFORCES, '4:A')).toBeNull();
    expect(validateExternalProblemKey(Platform.CODEFORCES, '1920:b2')).toBeNull();
    expect(validateExternalProblemKey(Platform.CODEFORCES, '4A')).not.toBeNull();

    expect(
      validatePlatformProblemUrl(Platform.LEETCODE, 'https://leetcode.com/problems/two-sum/'),
    ).toBeNull();
    expect(
      validatePlatformProblemUrl(Platform.LEETCODE, 'http://leetcode.com/problems/two-sum/'),
    ).not.toBeNull();
    expect(
      validatePlatformProblemUrl(
        Platform.LEETCODE,
        'https://codeforces.com/problemset/problem/4/A',
      ),
    ).not.toBeNull();
    expect(
      validatePlatformProblemUrl(
        Platform.CODEFORCES,
        'https://codeforces.com/problemset/problem/4/A',
      ),
    ).toBeNull();
  });

  it('normalizes topics and Codeforces index case cleanly in CreateProblemSchema', () => {
    const parsed = CreateProblemSchema.parse({
      platform: Platform.CODEFORCES,
      title: '  Watermelon  ',
      externalProblemKey: '4:a',
      problemUrl: 'https://codeforces.com/problemset/problem/4/A',
      difficulty: Difficulty.EASY,
      platformRating: 800,
      topics: ['Math', '  math  ', 'Implementation'],
    });

    expect(parsed.externalProblemKey).toBe('4:A');
    expect(parsed.topics).toEqual(['Math', 'Implementation']);
    expect(normalizeTopicSlug('  Dynamic   Programming ')).toBe('dynamic-programming');
  });

  it('computes advisory warnings for difficulty jumps, low topic diversity, and reuse', () => {
    const reuseMap = new Map<string, readonly number[]>([['p1', [3, 4]]]);
    const warnings = analyzeLevelSlotWarnings(
      [
        {
          slotOrder: 1,
          problem: {
            id: 'p1',
            title: 'Easy Start',
            difficulty: Difficulty.EASY,
            isActive: true,
            topics: [{ name: 'Arrays', slug: 'arrays' }],
          },
        },
        {
          slotOrder: 2,
          problem: {
            id: 'p2',
            title: 'Boss Hard',
            difficulty: Difficulty.HARD,
            isActive: true,
            topics: [{ name: 'Arrays', slug: 'arrays' }],
          },
        },
        {
          slotOrder: 3,
          problem: {
            id: 'p3',
            title: 'Third',
            difficulty: Difficulty.HARD,
            isActive: true,
            topics: [{ name: 'Arrays', slug: 'arrays' }],
          },
        },
        {
          slotOrder: 4,
          problem: {
            id: 'p4',
            title: 'Fourth',
            difficulty: Difficulty.HARD,
            isActive: true,
            topics: [{ name: 'Arrays', slug: 'arrays' }],
          },
        },
      ],
      reuseMap,
    );

    const codes = warnings.map((w) => w.code);
    expect(codes).toContain('CROSS_LEVEL_REUSE');
    expect(codes).toContain('DIFFICULTY_SPIKE');
    expect(codes).toContain('LOW_TOPIC_DIVERSITY');
  });

  it('neutralizes spreadsheet formula injection on CSV export cells', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('+1+1')).toBe('"\'+1+1"');
    expect(sanitizeCsvCell('-2*3')).toBe('"\'-2*3"');
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe('"\'@SUM(A1:A2)"');
    expect(sanitizeCsvCell('  =HYPERLINK()')).toBe('"\'  =HYPERLINK()"');
    expect(formatCsvRow(['Two Sum', '=evil'])).toBe('"Two Sum","\'=evil"');
  });
});
