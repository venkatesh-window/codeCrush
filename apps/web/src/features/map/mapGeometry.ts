import { LevelStatus, type Level, type MapDirection } from '@codecrush/shared';

export interface PositionedLevelNode {
  level: Level;
  xPercent: number;
  yPx: number;
}

export interface PathSegment {
  id: string;
  d: string;
  isUnlocked: boolean;
  isCompleted: boolean;
}

export interface WorldLayoutGeometry {
  nodes: PositionedLevelNode[];
  segments: PathSegment[];
  totalHeightPx: number;
}

const SVG_VIEWBOX_WIDTH = 1000;
const TOP_PADDING_PX = 96;
const ROW_SPACING_PX = 114;
const BOTTOM_PADDING_PX = 96;

export function buildWorldLayoutGeometry(
  worldLevels: readonly Level[],
  worldIndex: number,
  direction: MapDirection,
): WorldLayoutGeometry {
  const ordered = direction === 'bottom-to-top' ? [...worldLevels].reverse() : [...worldLevels];

  const nodes: PositionedLevelNode[] = ordered.map((level, idx) => {
    const phase = idx * 0.78 + worldIndex * 0.65;
    const xPercent = Math.round((50 + Math.sin(phase) * 27) * 100) / 100;
    const yPx = TOP_PADDING_PX + idx * ROW_SPACING_PX;
    return {
      level,
      xPercent,
      yPx,
    };
  });

  const segments: PathSegment[] = [];
  for (let i = 0; i < nodes.length - 1; i += 1) {
    const current = nodes[i];
    const next = nodes[i + 1];
    if (!current || !next) continue;

    const x1 = (current.xPercent / 100) * SVG_VIEWBOX_WIDTH;
    const y1 = current.yPx;
    const x2 = (next.xPercent / 100) * SVG_VIEWBOX_WIDTH;
    const y2 = next.yPx;
    const midY = (y1 + y2) / 2;

    const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;

    const isCompleted =
      current.level.status === LevelStatus.COMPLETED && next.level.status !== LevelStatus.LOCKED;
    const isUnlocked =
      current.level.status !== LevelStatus.LOCKED && next.level.status !== LevelStatus.LOCKED;

    segments.push({
      id: `seg-${current.level.levelNumber}-${next.level.levelNumber}`,
      d,
      isUnlocked,
      isCompleted,
    });
  }

  const totalHeightPx =
    nodes.length > 0
      ? TOP_PADDING_PX + (nodes.length - 1) * ROW_SPACING_PX + BOTTOM_PADDING_PX
      : 300;

  return {
    nodes,
    segments,
    totalHeightPx,
  };
}
