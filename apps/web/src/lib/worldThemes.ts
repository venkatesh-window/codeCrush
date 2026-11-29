import { WorldTheme } from '@codecrush/shared';

export interface WorldVisualConfig {
  theme: WorldTheme;
  skyVar: string;
  groundVar: string;
  pathVar: string;
  pathEdgeVar: string;
  accentVar: string;
  nodeBgClass: string;
  nodeBorderClass: string;
  nodeHoverClass: string;
  bannerGradientClass: string;
  pillBgClass: string;
  accentTextClass: string;
  glowColor: string;
}

export const WORLD_VISUAL_REGISTRY: Record<WorldTheme, WorldVisualConfig> = {
  [WorldTheme.VALLEY]: {
    theme: WorldTheme.VALLEY,
    skyVar: 'var(--biome-valley-sky)',
    groundVar: 'var(--biome-valley-ground)',
    pathVar: 'var(--biome-valley-path)',
    pathEdgeVar: 'var(--biome-valley-path-edge)',
    accentVar: 'var(--biome-valley-accent)',
    nodeBgClass: 'bg-emerald-500 text-white',
    nodeBorderClass: 'border-emerald-700 border-b-emerald-800',
    nodeHoverClass: 'hover:bg-emerald-400',
    bannerGradientClass: 'from-emerald-600 to-teal-600 dark:from-emerald-700 dark:to-teal-800',
    pillBgClass: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/80 dark:text-emerald-200',
    accentTextClass: 'text-emerald-700 dark:text-emerald-300',
    glowColor: 'rgba(24, 169, 87, 0.35)',
  },
  [WorldTheme.MOUNTAINS]: {
    theme: WorldTheme.MOUNTAINS,
    skyVar: 'var(--biome-mountains-sky)',
    groundVar: 'var(--biome-mountains-ground)',
    pathVar: 'var(--biome-mountains-path)',
    pathEdgeVar: 'var(--biome-mountains-path-edge)',
    accentVar: 'var(--biome-mountains-accent)',
    nodeBgClass: 'bg-blue-600 text-white',
    nodeBorderClass: 'border-blue-800 border-b-blue-900',
    nodeHoverClass: 'hover:bg-blue-500',
    bannerGradientClass: 'from-blue-600 to-indigo-700 dark:from-blue-700 dark:to-indigo-900',
    pillBgClass: 'bg-blue-100 text-blue-900 dark:bg-blue-950/80 dark:text-blue-200',
    accentTextClass: 'text-blue-700 dark:text-blue-300',
    glowColor: 'rgba(37, 99, 235, 0.35)',
  },
  [WorldTheme.FOREST]: {
    theme: WorldTheme.FOREST,
    skyVar: 'var(--biome-forest-sky)',
    groundVar: 'var(--biome-forest-ground)',
    pathVar: 'var(--biome-forest-path)',
    pathEdgeVar: 'var(--biome-forest-path-edge)',
    accentVar: 'var(--biome-forest-accent)',
    nodeBgClass: 'bg-teal-600 text-white',
    nodeBorderClass: 'border-teal-800 border-b-teal-950',
    nodeHoverClass: 'hover:bg-teal-500',
    bannerGradientClass: 'from-teal-600 to-cyan-700 dark:from-teal-700 dark:to-cyan-900',
    pillBgClass: 'bg-teal-100 text-teal-900 dark:bg-teal-950/80 dark:text-teal-200',
    accentTextClass: 'text-teal-700 dark:text-teal-300',
    glowColor: 'rgba(13, 148, 136, 0.35)',
  },
  [WorldTheme.KINGDOM]: {
    theme: WorldTheme.KINGDOM,
    skyVar: 'var(--biome-kingdom-sky)',
    groundVar: 'var(--biome-kingdom-ground)',
    pathVar: 'var(--biome-kingdom-path)',
    pathEdgeVar: 'var(--biome-kingdom-path-edge)',
    accentVar: 'var(--biome-kingdom-accent)',
    nodeBgClass: 'bg-violet-600 text-white',
    nodeBorderClass: 'border-violet-800 border-b-violet-950',
    nodeHoverClass: 'hover:bg-violet-500',
    bannerGradientClass: 'from-violet-600 to-purple-700 dark:from-violet-700 dark:to-purple-900',
    pillBgClass: 'bg-violet-100 text-violet-900 dark:bg-violet-950/80 dark:text-violet-200',
    accentTextClass: 'text-violet-700 dark:text-violet-300',
    glowColor: 'rgba(124, 58, 237, 0.35)',
  },
  [WorldTheme.CASTLE]: {
    theme: WorldTheme.CASTLE,
    skyVar: 'var(--biome-castle-sky)',
    groundVar: 'var(--biome-castle-ground)',
    pathVar: 'var(--biome-castle-path)',
    pathEdgeVar: 'var(--biome-castle-path-edge)',
    accentVar: 'var(--biome-castle-accent)',
    nodeBgClass: 'bg-amber-600 text-white',
    nodeBorderClass: 'border-amber-800 border-b-amber-950',
    nodeHoverClass: 'hover:bg-amber-500',
    bannerGradientClass: 'from-amber-600 to-orange-700 dark:from-amber-700 dark:to-orange-900',
    pillBgClass: 'bg-amber-100 text-amber-950 dark:bg-amber-950/80 dark:text-amber-200',
    accentTextClass: 'text-amber-700 dark:text-amber-300',
    glowColor: 'rgba(217, 119, 6, 0.38)',
  },
};
