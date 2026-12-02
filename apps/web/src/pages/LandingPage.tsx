import * as React from 'react';
import { Link } from 'react-router';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Code2,
  Compass,
  Crown,
  Flame,
  Layers,
  Lock,
  Play,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import { CANONICAL_WORLDS } from '@codecrush/shared';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, cn } from '@codecrush/ui';
import { useAuthStore } from '@/features/auth/store/authStore';
import { WORLD_VISUAL_REGISTRY } from '@/lib/worldThemes';

const PREVIEW_NODES = [
  { num: 1, x: 26, y: 42, state: 'completed' as const, label: 'Two Sum' },
  { num: 2, x: 70, y: 92, state: 'completed' as const, label: 'Prefix Trail' },
  { num: 3, x: 34, y: 150, state: 'completed' as const, label: 'Hash Crossing' },
  { num: 4, x: 74, y: 208, state: 'completed' as const, label: 'Greedy Pass' },
  { num: 5, x: 30, y: 268, state: 'completed' as const, label: 'Array Merge' },
  { num: 6, x: 66, y: 326, state: 'current' as const, label: 'Stack Gate' },
  { num: 7, x: 34, y: 382, state: 'locked' as const, label: 'Digit Forge' },
];

export function LandingPage() {
  const authStatus = useAuthStore((state) => state.status);
  const authUser = useAuthStore((state) => state.user);
  const isAuthenticated = authStatus === 'authenticated' && Boolean(authUser);

  return (
    <div className="space-y-16 pb-16 sm:space-y-24">
      <section className="relative overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--surface-card)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-emerald-400/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-10 h-72 w-72 rounded-full bg-amber-400/15 blur-3xl"
        />

        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="space-y-6 lg:col-span-7">
            <Badge variant="accent">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Persistent Accounts &amp; 100-Level Saga Map</span>
            </Badge>

            <h1 className="max-w-[20ch] font-display text-4xl font-bold leading-[1.06] tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-6xl">
              Master Algorithms Across 100 Living Game Levels.
            </h1>

            <p className="max-w-[60ch] text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              Journey across five distinct coding worlds from Beginner Valley to Dynamic Programming
              Castle. Create an account to save your progression or preview the interactive demo
              map.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              {isAuthenticated ? (
                <>
                  <Link to="/map">
                    <Button size="lg" variant="primary">
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                      <span>Continue Level {authUser?.currentLevel ?? 1}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </Link>
                  <Link to="/profile">
                    <Button size="lg" variant="secondary">
                      <span>View My Profile</span>
                    </Button>
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/register">
                    <Button size="lg" variant="primary">
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                      <span>Create Free Account</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button size="lg" variant="secondary">
                      <span>Sign In</span>
                    </Button>
                  </Link>
                  <Link to="/demo">
                    <Button size="lg" variant="outline">
                      <span>Try Demo Map</span>
                    </Button>
                  </Link>
                </>
              )}
            </div>

            <div className="grid max-w-lg grid-cols-3 gap-4 border-t border-[var(--border-subtle)] pt-6">
              <div>
                <p className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                  100
                </p>
                <p className="text-xs font-semibold text-[var(--text-muted)]">Winding Levels</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                  5 Worlds
                </p>
                <p className="text-xs font-semibold text-[var(--text-muted)]">Themed Biomes</p>
              </div>
              <div>
                <p className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                  6 Slots
                </p>
                <p className="text-xs font-semibold text-[var(--text-muted)]">Per Stage</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="relative overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--biome-valley-sky)] p-4 shadow-[var(--shadow-float)] sm:p-5"
            >
              <div className="mb-3 flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)]/95 px-3.5 py-2.5 backdrop-blur-xs">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]">
                    Topographical Atlas Preview
                  </p>
                  <p className="font-display text-sm font-bold text-[var(--text-primary)]">
                    Beginner Valley | Sector N-14
                  </p>
                </div>
                <div className="flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-1 text-xs font-bold tabular-nums text-[var(--text-primary)]">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />
                  <span>14 / 60</span>
                </div>
              </div>

              <div
                className="map-grid-surface relative h-[420px] w-full overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-subtle)]"
                style={{
                  background:
                    'linear-gradient(180deg, var(--biome-valley-sky) 0%, var(--biome-valley-ground) 100%)',
                }}
              >
                <svg
                  viewBox="0 0 100 420"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  <g
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.7"
                    className="text-emerald-900/15 dark:text-emerald-300/15"
                  >
                    <ellipse cx="22" cy="95" rx="28" ry="38" />
                    <ellipse cx="22" cy="95" rx="18" ry="24" />
                    <ellipse cx="82" cy="285" rx="30" ry="44" />
                    <ellipse cx="82" cy="285" rx="18" ry="26" />
                  </g>
                  <path
                    d="M 26 42 C 26 67, 70 67, 70 92 C 70 121, 34 121, 34 150 C 34 179, 74 179, 74 208 C 74 238, 30 238, 30 268 C 30 297, 66 297, 66 326"
                    transform="translate(0, 2)"
                    fill="none"
                    stroke="rgba(15, 23, 42, 0.16)"
                    strokeWidth="12"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path
                    d="M 26 42 C 26 67, 70 67, 70 92 C 70 121, 34 121, 34 150 C 34 179, 74 179, 74 208 C 74 238, 30 238, 30 268 C 30 297, 66 297, 66 326"
                    fill="none"
                    stroke="var(--biome-valley-path)"
                    strokeWidth="9"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path
                    d="M 26 42 C 26 67, 70 67, 70 92 C 70 121, 34 121, 34 150 C 34 179, 74 179, 74 208 C 74 238, 30 238, 30 268 C 30 297, 66 297, 66 326"
                    fill="none"
                    stroke="var(--biome-valley-accent)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path
                    d="M 66 326 C 66 354, 34 354, 34 382"
                    fill="none"
                    stroke="var(--biome-valley-path-edge)"
                    strokeWidth="3"
                    strokeDasharray="6 6"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>

                {PREVIEW_NODES.map((node) => (
                  <div
                    key={node.num}
                    style={{ left: `${node.x}%`, top: `${node.y}px` }}
                    className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-2"
                  >
                    <div
                      className={cn(
                        'flex h-11 w-11 items-center justify-center rounded-full border-2 border-b-4 font-display text-sm font-bold shadow-md',
                        node.state === 'completed'
                          ? 'border-emerald-800 bg-emerald-600 text-white'
                          : node.state === 'current'
                            ? 'border-amber-700 bg-amber-400 text-slate-950 ring-4 ring-amber-300/60'
                            : 'border-[var(--border-strong)] bg-[var(--surface-muted)] text-[var(--text-muted)]',
                      )}
                    >
                      {node.state === 'completed' ? (
                        <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />
                      ) : node.state === 'locked' ? (
                        <Lock className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        node.num
                      )}
                    </div>
                    <span className="hidden rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-card)]/95 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] shadow-xs sm:inline-block">
                      {node.label}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
              Five Distinct Coding Worlds
            </h2>
            <p className="max-w-[65ch] text-sm text-[var(--text-secondary)] sm:text-base">
              Every 20 levels introduces a fresh biome, curated algorithmic focus, and milestone
              gates.
            </p>
          </div>
          <Link
            to={isAuthenticated ? '/map' : '/demo'}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--action-primary-depth)] hover:underline dark:text-[var(--action-primary)]"
          >
            <span>
              {isAuthenticated ? 'Explore Full 100-Level Map' : 'Preview 100-Level Demo Map'}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {CANONICAL_WORLDS.map((world, idx) => {
            const visual = WORLD_VISUAL_REGISTRY[world.theme];
            const isLead = idx === 0;
            return (
              <Card
                key={world.id}
                className={cn(
                  'overflow-hidden',
                  isLead ? 'lg:col-span-6 lg:row-span-2' : 'lg:col-span-3',
                )}
              >
                <div
                  className={cn(
                    'bg-gradient-to-r px-5 py-4 text-white',
                    visual.bannerGradientClass,
                  )}
                >
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider opacity-90">
                    <span>World {idx + 1}</span>
                    <span>
                      Lv. {world.startLevel} to {world.endLevel}
                    </span>
                  </div>
                  <h3 className="mt-1 font-display text-xl font-bold">{world.name}</h3>
                </div>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{world.subtitle}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    {world.description}
                  </p>
                  {isLead ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5">
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-[var(--text-primary)]">
                          Starting Biome
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          New accounts begin at Level 1. Demo preview starts at Level 6.
                        </p>
                      </div>
                      <Link to={isAuthenticated ? '/map' : '/demo'}>
                        <Button size="sm">{isAuthenticated ? 'Open Map' : 'Demo Map'}</Button>
                      </Link>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-[var(--shadow-card)] sm:p-10">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-5">
              <Badge variant="info">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Core Progression Loop</span>
              </Badge>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                Built for Real Competitive Practice
              </h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                Solve curated problems directly on LeetCode and Codeforces in future phases, while
                testing the full interactive saga map and local simulation right now.
              </p>
            </div>

            <div className="divide-y divide-[var(--border-subtle)] lg:col-span-7">
              <div className="flex items-start gap-4 py-4 first:pt-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--action-primary-tint)] text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]">
                  <Code2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Six Problem Slots Per Level
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Every level mixes warmups, pattern twists, and boss drills across LeetCode and
                    Codeforces.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4 py-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--action-accent-tint)] text-[var(--action-accent-depth)] dark:text-[var(--action-accent)]">
                  <Trophy className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Stars, XP, and Milestone Gates
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Earn up to three stars per level and conquer crowned milestone checkpoints every
                    10th stage.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4 py-4 last:pb-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--status-info-bg)] text-[var(--status-info)]">
                  <Flame className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Automatic LeetCode &amp; Codeforces Sync
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Verify solved LeetCode and Codeforces problems straight from the level modal, or
                    pair the Chrome extension for one-click tracking.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-[var(--radius-xl)] border border-[var(--action-primary-depth)] bg-[var(--action-primary)] p-6 text-white shadow-[var(--shadow-float)] sm:flex-row sm:items-center sm:p-8">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-100">
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>Ready to Play</span>
            </div>
            <h2 className="font-display text-2xl font-bold sm:text-3xl">
              {isAuthenticated
                ? `Continue from Level ${authUser?.currentLevel ?? 1} on Your Saga Map`
                : 'Start Your Coding Adventure at Level 1'}
            </h2>
          </div>
          <Link to={isAuthenticated ? '/map' : '/register'}>
            <Button variant="accent" size="lg">
              <Crown className="h-4 w-4" aria-hidden="true" />
              <span>{isAuthenticated ? 'Open Saga Map' : 'Create Free Account'}</span>
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
