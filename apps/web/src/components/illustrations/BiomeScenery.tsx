import * as React from 'react';
import { WorldTheme } from '@codecrush/shared';

interface BiomeSceneryProps {
  theme: WorldTheme;
}

export function BiomeScenery({ theme }: BiomeSceneryProps) {
  if (theme === WorldTheme.VALLEY) {
    return (
      <svg
        viewBox="0 0 1000 600"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
      >
        <circle cx="140" cy="110" r="46" fill="#fde68a" opacity="0.45" />
        <path
          d="M0 460 Q220 340 480 430 T1000 390 L1000 600 L0 600 Z"
          fill="currentColor"
          className="text-emerald-300/35 dark:text-emerald-900/35"
        />
        <path
          d="M0 520 Q300 430 620 500 T1000 470 L1000 600 L0 600 Z"
          fill="currentColor"
          className="text-emerald-400/30 dark:text-emerald-800/30"
        />
        <g className="text-emerald-700/20 dark:text-emerald-400/15" fill="currentColor">
          <circle cx="95" cy="280" r="32" />
          <circle cx="122" cy="295" r="24" />
          <circle cx="885" cy="220" r="36" />
          <circle cx="915" cy="240" r="26" />
        </g>
      </svg>
    );
  }

  if (theme === WorldTheme.MOUNTAINS) {
    return (
      <svg
        viewBox="0 0 1000 600"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
      >
        <polygon
          points="0,600 180,230 370,600"
          fill="currentColor"
          className="text-blue-300/35 dark:text-blue-900/40"
        />
        <polygon points="180,230 135,318 175,302 205,326 226,315" fill="#ffffff" opacity="0.45" />
        <polygon
          points="610,600 820,180 1020,600"
          fill="currentColor"
          className="text-indigo-300/35 dark:text-indigo-900/40"
        />
        <polygon points="820,180 768,284 812,268 846,294 872,282" fill="#ffffff" opacity="0.45" />
      </svg>
    );
  }

  if (theme === WorldTheme.FOREST) {
    return (
      <svg
        viewBox="0 0 1000 600"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
      >
        <g className="text-teal-500/20 dark:text-teal-800/35" fill="currentColor">
          <polygon points="85,180 40,340 130,340" />
          <polygon points="85,260 30,430 140,430" />
          <polygon points="905,150 855,320 955,320" />
          <polygon points="905,240 845,420 965,420" />
        </g>
        <circle cx="150" cy="460" r="10" fill="#5eead4" opacity="0.45" />
        <circle cx="845" cy="410" r="8" fill="#5eead4" opacity="0.45" />
        <circle cx="115" cy="195" r="7" fill="#99f6e4" opacity="0.4" />
      </svg>
    );
  }

  if (theme === WorldTheme.KINGDOM) {
    return (
      <svg
        viewBox="0 0 1000 600"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-50"
      >
        <g className="text-violet-400/25 dark:text-violet-800/35" fill="currentColor">
          <rect x="60" y="260" width="90" height="340" rx="4" />
          <polygon points="60,260 105,190 150,260" />
          <rect x="850" y="230" width="95" height="370" rx="4" />
          <polygon points="850,230 897,155 945,230" />
        </g>
        <path
          d="M150 480 Q500 390 850 480"
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeDasharray="12 12"
          className="text-violet-400/30 dark:text-violet-500/25"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 1000 600"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
    >
      <g className="text-amber-400/25 dark:text-amber-700/25" fill="currentColor">
        <polygon points="55,600 55,210 105,140 155,210 155,600" />
        <polygon points="845,600 845,190 900,120 955,190 955,600" />
      </g>
      <circle cx="130" cy="120" r="4" fill="#fbbf24" opacity="0.65" />
      <circle cx="870" cy="100" r="5" fill="#fbbf24" opacity="0.65" />
      <circle cx="810" cy="270" r="3.5" fill="#fb923c" opacity="0.55" />
    </svg>
  );
}
