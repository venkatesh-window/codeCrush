import * as React from 'react';
import { WorldTheme } from '@codecrush/shared';

interface BiomeSceneryProps {
  theme: WorldTheme;
}

function CartographicGridOverlay() {
  return (
    <g aria-hidden="true">
      <g
        stroke="currentColor"
        strokeWidth="1"
        fill="none"
        className="text-slate-900/8 dark:text-slate-200/8"
      >
        <path d="M 80 0 V 1200 M 280 0 V 1200 M 500 0 V 1200 M 720 0 V 1200 M 920 0 V 1200" />
        <path d="M 0 180 H 1000 M 0 420 H 1000 M 0 660 H 1000 M 0 900 H 1000" />
      </g>
      <g
        transform="translate(918, 86)"
        className="text-slate-900/20 dark:text-slate-100/20"
        fill="none"
        stroke="currentColor"
      >
        <circle cx="0" cy="0" r="28" strokeWidth="1.2" strokeDasharray="3 3" />
        <circle cx="0" cy="0" r="18" strokeWidth="1" />
        <path d="M 0 -34 V 34 M -34 0 H 34" strokeWidth="1" />
        <polygon points="0,-24 -5,-4 5,-4" fill="currentColor" stroke="none" />
        <text
          x="0"
          y="-38"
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
    </g>
  );
}

export function BiomeScenery({ theme }: BiomeSceneryProps) {
  if (theme === WorldTheme.VALLEY) {
    return (
      <svg
        viewBox="0 0 1000 1200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <CartographicGridOverlay />
        <g
          fill="none"
          stroke="currentColor"
          className="text-emerald-800/12 dark:text-emerald-300/12"
          strokeWidth="1.5"
        >
          <path d="M -40 210 C 180 140, 320 290, 560 220 C 760 160, 880 260, 1040 190" />
          <path d="M -40 250 C 170 185, 310 330, 555 260 C 760 205, 890 300, 1040 235" />
          <path d="M 40 490 C 210 420, 290 540, 440 500 C 570 465, 650 390, 840 440" />
          <ellipse cx="185" cy="760" rx="190" ry="95" />
          <ellipse cx="185" cy="760" rx="135" ry="62" />
          <ellipse cx="185" cy="760" rx="80" ry="34" />
          <ellipse cx="835" cy="960" rx="180" ry="88" />
          <ellipse cx="835" cy="960" rx="115" ry="52" />
        </g>

        <path
          d="M 880 -20 C 790 140, 910 280, 790 460 C 680 625, 860 790, 770 1020 L 720 1220"
          fill="none"
          stroke="currentColor"
          strokeWidth="44"
          strokeLinecap="round"
          className="text-sky-400/20 dark:text-sky-500/15"
        />
        <path
          d="M 880 -20 C 790 140, 910 280, 790 460 C 680 625, 860 790, 770 1020 L 720 1220"
          fill="none"
          stroke="currentColor"
          strokeWidth="16"
          strokeLinecap="round"
          className="text-sky-500/22 dark:text-sky-300/18"
        />

        <path
          d="M0 980 Q240 870 510 950 T1000 900 L1000 1200 L0 1200 Z"
          fill="currentColor"
          className="text-emerald-500/12 dark:text-emerald-950/45"
        />
        <g fill="currentColor" className="text-emerald-700/16 dark:text-emerald-300/12">
          <circle cx="92" cy="310" r="24" />
          <circle cx="118" cy="322" r="18" />
          <circle cx="132" cy="870" r="28" />
          <circle cx="164" cy="884" r="20" />
          <circle cx="882" cy="645" r="26" />
          <circle cx="910" cy="662" r="18" />
        </g>
      </svg>
    );
  }

  if (theme === WorldTheme.MOUNTAINS) {
    return (
      <svg
        viewBox="0 0 1000 1200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <CartographicGridOverlay />
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="text-blue-900/14 dark:text-sky-300/14"
        >
          <path d="M -30 340 L 140 230 L 290 310 L 440 190 L 620 295 L 810 170 L 1030 280" />
          <path d="M -30 390 L 145 275 L 295 355 L 445 240 L 625 340 L 810 218 L 1030 330" />
          <polygon points="175,680 90,770 155,830 265,785 250,700" />
          <polygon points="175,705 120,766 160,806 238,776 226,718" />
          <polygon points="825,840 720,940 805,1015 920,960 900,855" />
          <polygon points="825,868 750,940 812,990 890,952 878,880" />
        </g>

        <g fill="currentColor" className="text-blue-500/12 dark:text-blue-900/35">
          <polygon points="0,1200 165,790 355,1200" />
          <polygon points="645,1200 845,730 1040,1200" />
        </g>
        <g fill="currentColor" className="text-white/45 dark:text-slate-200/15">
          <polygon points="165,790 128,880 162,866 190,888 206,878" />
          <polygon points="845,730 798,844 840,828 874,854 896,842" />
        </g>
      </svg>
    );
  }

  if (theme === WorldTheme.FOREST) {
    return (
      <svg
        viewBox="0 0 1000 1200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <CartographicGridOverlay />
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="text-teal-900/14 dark:text-teal-300/14"
        >
          <path d="M 60 170 Q 240 240 160 410 T 210 720" />
          <path d="M 95 160 Q 275 235 195 405 T 245 715" />
          <ellipse cx="830" cy="480" rx="160" ry="120" />
          <ellipse cx="830" cy="480" rx="108" ry="76" />
          <ellipse cx="170" cy="960" rx="150" ry="90" />
        </g>
        <g fill="currentColor" className="text-teal-700/15 dark:text-teal-300/12">
          <polygon points="88,230 48,340 128,340" />
          <polygon points="88,285 40,405 136,405" />
          <polygon points="905,360 860,480 950,480" />
          <polygon points="905,425 852,555 958,555" />
          <polygon points="120,860 80,970 160,970" />
        </g>
        <circle cx="155" cy="640" r="6" fill="currentColor" className="text-teal-500/40" />
        <circle cx="835" cy="790" r="5" fill="currentColor" className="text-teal-500/40" />
      </svg>
    );
  }

  if (theme === WorldTheme.KINGDOM) {
    return (
      <svg
        viewBox="0 0 1000 1200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <CartographicGridOverlay />
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="text-violet-900/15 dark:text-violet-300/15"
        >
          <rect x="65" y="180" width="130" height="130" rx="6" />
          <rect x="85" y="200" width="90" height="90" rx="4" />
          <circle cx="855" cy="540" r="110" />
          <circle cx="855" cy="540" r="72" />
          <path d="M 100 880 H 900" strokeDasharray="8 10" />
        </g>
        <g fill="currentColor" className="text-violet-600/12 dark:text-violet-400/14">
          <rect x="74" y="760" width="76" height="250" rx="4" />
          <polygon points="74,760 112,700 150,760" />
          <rect x="850" y="740" width="78" height="270" rx="4" />
          <polygon points="850,740 889,675 928,740" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 1000 1200"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <CartographicGridOverlay />
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="text-amber-900/16 dark:text-amber-400/16"
      >
        <ellipse cx="185" cy="360" rx="150" ry="110" />
        <ellipse cx="185" cy="360" rx="95" ry="66" />
        <ellipse cx="825" cy="790" rx="175" ry="120" />
        <ellipse cx="825" cy="790" rx="112" ry="74" />
      </g>
      <g fill="currentColor" className="text-amber-700/15 dark:text-amber-500/14">
        <polygon points="65,1040 65,780 112,715 159,780 159,1040" />
        <polygon points="842,1040 842,755 894,688 946,755 946,1040" />
      </g>
    </svg>
  );
}
