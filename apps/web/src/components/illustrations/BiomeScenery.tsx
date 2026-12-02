import * as React from 'react';
import { WorldTheme } from '@codecrush/shared';
import type { PositionedLevelNode } from '@/features/map/mapGeometry';

interface BiomeSceneryProps {
  theme: WorldTheme;
  totalHeightPx?: number;
  nodes?: readonly PositionedLevelNode[];
}

function ValleyLandmark({ x, y, flip }: { x: number; y: number; flip: boolean }) {
  const dir = flip ? -1 : 1;
  return (
    <g transform={`translate(${x}, ${y}) scale(${dir}, 1)`}>
      <ellipse
        cx="0"
        cy="36"
        rx="74"
        ry="28"
        fill="currentColor"
        className="text-emerald-600/14 dark:text-emerald-950/55"
      />
      <ellipse
        cx="14"
        cy="24"
        rx="52"
        ry="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        className="text-emerald-800/18 dark:text-emerald-300/15"
      />
      <circle
        cx="-24"
        cy="6"
        r="22"
        fill="currentColor"
        className="text-emerald-600/24 dark:text-emerald-700/35"
      />
      <circle
        cx="-12"
        cy="-6"
        r="17"
        fill="currentColor"
        className="text-emerald-500/26 dark:text-emerald-500/25"
      />
      <circle
        cx="14"
        cy="12"
        r="16"
        fill="currentColor"
        className="text-emerald-700/20 dark:text-emerald-800/35"
      />
      <rect
        x="26"
        y="8"
        width="24"
        height="18"
        rx="3"
        fill="currentColor"
        className="text-amber-800/28 dark:text-amber-600/25"
      />
      <polygon
        points="22,9 38,-4 54,9"
        fill="currentColor"
        className="text-orange-700/32 dark:text-orange-500/30"
      />
    </g>
  );
}

function MountainLandmark({ x, y, flip }: { x: number; y: number; flip: boolean }) {
  const dir = flip ? -1 : 1;
  return (
    <g transform={`translate(${x}, ${y}) scale(${dir}, 1)`}>
      <polygon
        points="-68,46 -12,-38 42,46"
        fill="currentColor"
        className="text-blue-500/20 dark:text-blue-900/45"
      />
      <polygon
        points="-12,-38 42,46 10,46 -12,-14"
        fill="currentColor"
        className="text-indigo-900/12 dark:text-slate-950/35"
      />
      <polygon
        points="-12,-38 -31,-8 -14,-15 -2,-4 10,-12"
        fill="currentColor"
        className="text-white/70 dark:text-slate-200/25"
      />
      <polygon
        points="10,46 48,-12 86,46"
        fill="currentColor"
        className="text-indigo-500/18 dark:text-indigo-900/40"
      />
      <polygon
        points="48,-12 36,7 48,3 59,9"
        fill="currentColor"
        className="text-white/60 dark:text-slate-200/20"
      />
      <ellipse
        cx="-26"
        cy="52"
        rx="46"
        ry="12"
        fill="currentColor"
        className="text-sky-400/22 dark:text-sky-400/15"
      />
    </g>
  );
}

function ForestLandmark({ x, y, flip }: { x: number; y: number; flip: boolean }) {
  const dir = flip ? -1 : 1;
  return (
    <g transform={`translate(${x}, ${y}) scale(${dir}, 1)`}>
      <ellipse
        cx="0"
        cy="40"
        rx="68"
        ry="20"
        fill="currentColor"
        className="text-teal-700/14 dark:text-teal-950/50"
      />
      <polygon
        points="-32,-34 -60,22 -4,22"
        fill="currentColor"
        className="text-teal-700/26 dark:text-teal-600/28"
      />
      <polygon
        points="-32,-12 -66,38 2,38"
        fill="currentColor"
        className="text-teal-800/22 dark:text-teal-700/28"
      />
      <polygon
        points="18,-22 -6,28 42,28"
        fill="currentColor"
        className="text-emerald-700/24 dark:text-emerald-500/22"
      />
      <polygon
        points="18,-2 -12,42 48,42"
        fill="currentColor"
        className="text-teal-900/18 dark:text-teal-800/28"
      />
      <circle
        cx="-6"
        cy="-18"
        r="5"
        fill="currentColor"
        className="text-teal-300/60 dark:text-teal-300/45"
      />
      <circle
        cx="44"
        cy="-6"
        r="4"
        fill="currentColor"
        className="text-emerald-300/60 dark:text-emerald-300/45"
      />
    </g>
  );
}

function KingdomLandmark({ x, y, flip }: { x: number; y: number; flip: boolean }) {
  const dir = flip ? -1 : 1;
  return (
    <g transform={`translate(${x}, ${y}) scale(${dir}, 1)`}>
      <rect
        x="-46"
        y="-8"
        width="28"
        height="54"
        rx="3"
        fill="currentColor"
        className="text-violet-600/22 dark:text-violet-900/45"
      />
      <polygon
        points="-50,-8 -32,-34 -14,-8"
        fill="currentColor"
        className="text-purple-700/30 dark:text-violet-600/35"
      />
      <rect
        x="-18"
        y="16"
        width="52"
        height="30"
        rx="2"
        fill="currentColor"
        className="text-violet-500/18 dark:text-violet-800/35"
      />
      <rect
        x="24"
        y="-16"
        width="26"
        height="62"
        rx="3"
        fill="currentColor"
        className="text-violet-700/24 dark:text-violet-900/50"
      />
      <polygon
        points="20,-16 37,-42 54,-16"
        fill="currentColor"
        className="text-amber-500/38 dark:text-amber-400/30"
      />
      <line
        x1="37"
        y1="-42"
        x2="37"
        y2="-56"
        stroke="currentColor"
        strokeWidth="2"
        className="text-amber-600/45"
      />
      <polygon points="37,-56 54,-50 37,-44" fill="currentColor" className="text-amber-500/50" />
    </g>
  );
}

function CastleLandmark({ x, y, flip }: { x: number; y: number; flip: boolean }) {
  const dir = flip ? -1 : 1;
  return (
    <g transform={`translate(${x}, ${y}) scale(${dir}, 1)`}>
      <ellipse
        cx="0"
        cy="46"
        rx="74"
        ry="18"
        fill="currentColor"
        className="text-orange-600/18 dark:text-orange-600/16"
      />
      <polygon
        points="-48,46 -48,-18 -30,-38 -12,-18 -12,46"
        fill="currentColor"
        className="text-amber-800/26 dark:text-amber-950/65"
      />
      <polygon
        points="10,46 10,-26 30,-48 50,-26 50,46"
        fill="currentColor"
        className="text-orange-900/24 dark:text-stone-900/70"
      />
      <rect
        x="-14"
        y="12"
        width="26"
        height="34"
        fill="currentColor"
        className="text-amber-900/22 dark:text-stone-900/60"
      />
      <circle cx="-30" cy="-4" r="4" fill="currentColor" className="text-amber-400/75" />
      <circle cx="30" cy="-10" r="5" fill="currentColor" className="text-orange-400/80" />
      <circle cx="0" cy="26" r="4.5" fill="currentColor" className="text-amber-500/65" />
    </g>
  );
}

export function BiomeScenery({ theme, totalHeightPx = 1200, nodes = [] }: BiomeSceneryProps) {
  const safeHeight = Math.max(600, totalHeightPx);
  const landmarks = React.useMemo(() => {
    if (nodes.length > 0) {
      return nodes
        .filter((_, idx) => idx % 2 === 1)
        .map((node, idx) => {
          // Place terrain scenery on the opposite side of the sinuous road so it never crowds labels.
          const placeOnLeft = node.xPercent >= 50;
          const x = placeOnLeft ? 120 + (idx % 2) * 35 : 880 - (idx % 2) * 35;
          return { x, y: node.yPx, flip: placeOnLeft };
        });
    }
    return [
      { x: 140, y: Math.round(safeHeight * 0.25), flip: false },
      { x: 860, y: Math.round(safeHeight * 0.52), flip: true },
      { x: 145, y: Math.round(safeHeight * 0.78), flip: false },
    ];
  }, [nodes, safeHeight]);

  const contourStep = 360;
  const contourBands = Math.max(2, Math.ceil(safeHeight / contourStep));

  return (
    <svg
      viewBox={`0 0 1000 ${safeHeight}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        className="text-slate-900/10 dark:text-slate-200/10"
      >
        {Array.from({ length: contourBands }).map((_, bandIdx) => {
          const yBase = bandIdx * contourStep + 140;
          return (
            <g key={bandIdx}>
              <path
                d={`M -30 ${yBase} C 210 ${yBase - 70}, 380 ${yBase + 65}, 620 ${yBase - 25} C 790 ${yBase - 80}, 900 ${yBase + 40}, 1030 ${yBase - 15}`}
              />
              <path
                d={`M -30 ${yBase + 48} C 220 ${yBase - 18}, 395 ${yBase + 110}, 635 ${yBase + 22} C 800 ${yBase - 32}, 905 ${yBase + 85}, 1030 ${yBase + 34}`}
              />
              <ellipse cx={bandIdx % 2 === 0 ? 155 : 845} cy={yBase + 150} rx="135" ry="70" />
              <ellipse cx={bandIdx % 2 === 0 ? 155 : 845} cy={yBase + 150} rx="82" ry="42" />
            </g>
          );
        })}
      </g>

      {theme === WorldTheme.VALLEY ? (
        <path
          d={`M 895 -20 C 780 ${Math.round(safeHeight * 0.22)}, 930 ${Math.round(safeHeight * 0.45)}, 770 ${Math.round(safeHeight * 0.68)} C 670 ${Math.round(safeHeight * 0.84)}, 860 ${Math.round(safeHeight * 0.94)}, 740 ${safeHeight + 30}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="36"
          strokeLinecap="round"
          className="text-sky-400/20 dark:text-sky-400/12"
        />
      ) : null}

      <g
        transform="translate(918, 76)"
        className="text-slate-900/25 dark:text-slate-100/25"
        fill="none"
        stroke="currentColor"
      >
        <circle cx="0" cy="0" r="26" strokeWidth="1.2" strokeDasharray="3 3" />
        <circle cx="0" cy="0" r="16" strokeWidth="1" />
        <path d="M 0 -30 V 30 M -30 0 H 30" strokeWidth="1" />
        <polygon points="0,-22 -4,-4 4,-4" fill="currentColor" stroke="none" />
        <text
          x="0"
          y="-34"
          textAnchor="middle"
          fontSize="9"
          fontWeight="700"
          fill="currentColor"
          stroke="none"
          letterSpacing="1.2"
        >
          N
        </text>
      </g>

      {landmarks.map((item, idx) => {
        switch (theme) {
          case WorldTheme.VALLEY:
            return <ValleyLandmark key={idx} x={item.x} y={item.y} flip={item.flip} />;
          case WorldTheme.MOUNTAINS:
            return <MountainLandmark key={idx} x={item.x} y={item.y} flip={item.flip} />;
          case WorldTheme.FOREST:
            return <ForestLandmark key={idx} x={item.x} y={item.y} flip={item.flip} />;
          case WorldTheme.KINGDOM:
            return <KingdomLandmark key={idx} x={item.x} y={item.y} flip={item.flip} />;
          case WorldTheme.CASTLE:
            return <CastleLandmark key={idx} x={item.x} y={item.y} flip={item.flip} />;
        }
      })}
    </svg>
  );
}
