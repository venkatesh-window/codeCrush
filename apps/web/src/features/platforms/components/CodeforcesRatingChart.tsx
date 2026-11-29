import * as React from 'react';
import { TrendingUp } from 'lucide-react';
import type { CodeforcesRatingHistoryResponse } from '@codecrush/shared';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from '@codecrush/ui';

interface CodeforcesRatingChartProps {
  ratingData: CodeforcesRatingHistoryResponse | undefined;
  isLoading: boolean;
  isError: boolean;
}

const CHART_WIDTH = 640;
const CHART_HEIGHT = 220;
const PAD_LEFT = 46;
const PAD_RIGHT = 18;
const PAD_TOP = 18;
const PAD_BOTTOM = 30;

export function CodeforcesRatingChart({
  ratingData,
  isLoading,
  isError,
}: CodeforcesRatingChartProps) {
  const [selectedIndex, setSelectedIndex] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (ratingData && ratingData.history.length > 0) {
      setSelectedIndex(ratingData.history.length - 1);
    } else {
      setSelectedIndex(null);
    }
  }, [ratingData]);

  if (isLoading) {
    return <Skeleton className="h-64 w-full rounded-[var(--radius-xl)]" />;
  }

  if (isError) {
    return (
      <Card>
        <CardContent className="p-6 text-sm font-medium text-[var(--action-destructive)]">
          Unable to load Codeforces rating history right now.
        </CardContent>
      </Card>
    );
  }

  if (!ratingData || !ratingData.handle) {
    return null;
  }

  const history = ratingData.history;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[var(--status-info)]" aria-hidden="true" />
              <span>Codeforces Rating Progression</span>
            </CardTitle>
            <CardDescription>
              Public contest rating changes cached from Codeforces for {ratingData.handle}.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">Contests: {ratingData.contestCount}</Badge>
            <Badge variant="info">Current: {ratingData.currentRating ?? 'Unrated'}</Badge>
            <Badge variant="success">Max: {ratingData.maximumRating ?? 'Unrated'}</Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {history.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-elevated)] p-6 text-center">
            <p className="font-display text-sm font-bold text-[var(--text-primary)]">
              No Rated Contest History Found
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              This handle currently has zero official rated Codeforces contests.
            </p>
          </div>
        ) : (
          <>
            {(() => {
              const ratings = history.map((pt) => pt.newRating);
              const rawMin = Math.min(...ratings);
              const rawMax = Math.max(...ratings);
              const minY = Math.floor((rawMin - 80) / 50) * 50;
              const maxY = Math.ceil((rawMax + 80) / 50) * 50;
              const rangeY = Math.max(100, maxY - minY);
              const innerW = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
              const innerH = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

              const coords = history.map((pt, idx) => {
                const x =
                  history.length === 1
                    ? PAD_LEFT + innerW / 2
                    : PAD_LEFT + (idx / (history.length - 1)) * innerW;
                const y = PAD_TOP + innerH - ((pt.newRating - minY) / rangeY) * innerH;
                return { x, y, pt, idx };
              });

              const linePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
              const areaPoints = [
                `${coords[0]!.x.toFixed(1)},${(PAD_TOP + innerH).toFixed(1)}`,
                linePoints,
                `${coords[coords.length - 1]!.x.toFixed(1)},${(PAD_TOP + innerH).toFixed(1)}`,
              ].join(' ');

              const ticks = [0, 0.5, 1].map((ratio) => {
                const val = Math.round(minY + ratio * rangeY);
                const y = PAD_TOP + innerH - ratio * innerH;
                return { val, y };
              });

              const focused =
                selectedIndex !== null && coords[selectedIndex]
                  ? coords[selectedIndex]!
                  : coords[coords.length - 1]!;
              const delta = focused.pt.newRating - focused.pt.oldRating;

              return (
                <div className="space-y-3">
                  <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3">
                    <svg
                      viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
                      role="img"
                      aria-label={`Codeforces rating progression chart with ${history.length} rated contests`}
                      className="h-52 w-full overflow-visible"
                    >
                      {ticks.map((tick) => (
                        <g key={tick.val}>
                          <line
                            x1={PAD_LEFT}
                            x2={CHART_WIDTH - PAD_RIGHT}
                            y1={tick.y}
                            y2={tick.y}
                            stroke="var(--border-subtle)"
                            strokeDasharray="4 4"
                          />
                          <text
                            x={PAD_LEFT - 8}
                            y={tick.y + 4}
                            textAnchor="end"
                            className="fill-[var(--text-muted)] text-[11px] font-semibold"
                          >
                            {tick.val}
                          </text>
                        </g>
                      ))}

                      {coords.length > 1 ? (
                        <polygon points={areaPoints} fill="var(--status-info)" fillOpacity="0.14" />
                      ) : null}

                      {coords.length > 1 ? (
                        <polyline
                          fill="none"
                          stroke="var(--status-info)"
                          strokeWidth="2.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={linePoints}
                        />
                      ) : null}

                      {coords.map((c) => {
                        const active = c.idx === focused.idx;
                        return (
                          <g key={c.pt.contestId}>
                            <circle
                              cx={c.x}
                              cy={c.y}
                              r={active ? 6 : 4}
                              fill={active ? 'var(--action-primary)' : 'var(--status-info)'}
                              stroke="var(--surface-card)"
                              strokeWidth="2"
                              className="cursor-pointer transition-all"
                              onClick={() => setSelectedIndex(c.idx)}
                              onMouseEnter={() => setSelectedIndex(c.idx)}
                            >
                              <title>
                                {`${c.pt.contestName}: ${c.pt.newRating} (${new Date(c.pt.ratedAt).toLocaleDateString()})`}
                              </title>
                            </circle>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  <div className="flex flex-col justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[var(--text-primary)]">
                        #{focused.idx + 1} | {focused.pt.contestName}
                      </p>
                      <p className="text-[var(--text-muted)]">
                        {new Date(focused.pt.ratedAt).toLocaleDateString()} | Rank #
                        {focused.pt.rank}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 font-mono-code font-bold">
                      <span className="text-[var(--text-primary)]">
                        Rating {focused.pt.newRating}
                      </span>
                      <Badge variant={delta >= 0 ? 'success' : 'destructive'}>
                        {delta >= 0 ? `+${delta}` : delta}
                      </Badge>
                    </div>
                  </div>
                </div>
              );
            })()}
          </>
        )}
      </CardContent>
    </Card>
  );
}
