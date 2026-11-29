import { describe, expect, it } from 'vitest';
import {
  CANONICAL_CATALOG,
  createInitialDemoProgression,
  deriveLevelsWithProgression,
} from '@codecrush/shared';
import { buildWorldLayoutGeometry } from './mapGeometry';

describe('buildWorldLayoutGeometry', () => {
  it('generates 20 positioned nodes and 19 SVG path segments for a world', () => {
    const levels = deriveLevelsWithProgression(
      createInitialDemoProgression(),
      CANONICAL_CATALOG.levels,
    );
    const world1Levels = levels.slice(0, 20);
    const geometry = buildWorldLayoutGeometry(world1Levels, 0, 'top-to-bottom');

    expect(geometry.nodes).toHaveLength(20);
    expect(geometry.segments).toHaveLength(19);
    expect(geometry.nodes[0]?.level.levelNumber).toBe(1);
    expect(geometry.nodes[19]?.level.levelNumber).toBe(20);

    for (const node of geometry.nodes) {
      expect(node.xPercent).toBeGreaterThanOrEqual(20);
      expect(node.xPercent).toBeLessThanOrEqual(80);
    }

    expect(geometry.segments[0]?.isCompleted).toBe(true);
    expect(geometry.segments[5]?.isUnlocked).toBe(false);
  });

  it('reverses level order cleanly when direction is bottom-to-top', () => {
    const levels = deriveLevelsWithProgression(
      createInitialDemoProgression(),
      CANONICAL_CATALOG.levels,
    );
    const world1Levels = levels.slice(0, 20);
    const geometry = buildWorldLayoutGeometry(world1Levels, 0, 'bottom-to-top');

    expect(geometry.nodes[0]?.level.levelNumber).toBe(20);
    expect(geometry.nodes[19]?.level.levelNumber).toBe(1);
  });
});
