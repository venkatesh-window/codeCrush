import * as React from 'react';
import { cn } from '@codecrush/ui';
import { resolveApiAssetUrl } from '@/lib/apiClient';

export const AVATAR_OPTIONS = [
  { id: 'compass-fox', label: 'Compass Fox' },
  { id: 'owl-sage', label: 'Owl Sage' },
  { id: 'cyber-lynx', label: 'Apex Lynx' },
  { id: 'star-falcon', label: 'Summit Falcon' },
] as const;

export type AvatarId = (typeof AVATAR_OPTIONS)[number]['id'];

interface AvatarEmblemProps {
  avatarId: string;
  avatarUrl?: string | null;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function AvatarEmblem({
  avatarId,
  avatarUrl,
  alt = 'Adventurer avatar',
  size = 'md',
  className,
}: AvatarEmblemProps) {
  const [imageFailed, setImageFailed] = React.useState(false);
  const resolvedUrl = resolveApiAssetUrl(avatarUrl);

  React.useEffect(() => {
    setImageFailed(false);
  }, [resolvedUrl]);

  const dimension = size === 'lg' ? 'h-16 w-16' : size === 'sm' ? 'h-8 w-8' : 'h-10 w-10';

  if (resolvedUrl && !imageFailed) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white/80 bg-[var(--surface-elevated)] shadow-sm',
          dimension,
          className,
        )}
      >
        <img
          src={resolvedUrl}
          alt={alt}
          onError={() => setImageFailed(true)}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  const palette =
    avatarId === 'owl-sage'
      ? { bg: '#2563eb', ring: '#93c5fd', accent: '#fde047' }
      : avatarId === 'cyber-lynx'
        ? { bg: '#7c3aed', ring: '#c4b5fd', accent: '#34d399' }
        : avatarId === 'star-falcon'
          ? { bg: '#0d9488', ring: '#99f6e4', accent: '#fbbf24' }
          : { bg: '#ea580c', ring: '#fed7aa', accent: '#fef08a' };

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white/80 shadow-sm',
        dimension,
        className,
      )}
      style={{ backgroundColor: palette.bg }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="h-full w-full">
        <circle cx="32" cy="32" r="29" fill={palette.bg} />
        <circle
          cx="32"
          cy="32"
          r="25"
          fill="none"
          stroke={palette.ring}
          strokeWidth="2"
          opacity="0.55"
        />
        {avatarId === 'owl-sage' ? (
          <g>
            <path d="M18 22 L24 14 L29 21 Z" fill="#f8fafc" />
            <path d="M46 22 L40 14 L35 21 Z" fill="#f8fafc" />
            <circle cx="32" cy="34" r="15" fill="#e2e8f0" />
            <circle cx="26" cy="32" r="5" fill="#1e293b" />
            <circle cx="38" cy="32" r="5" fill="#1e293b" />
            <circle cx="27" cy="31" r="1.8" fill="#ffffff" />
            <circle cx="39" cy="31" r="1.8" fill="#ffffff" />
            <polygon points="32,35 29,40 35,40" fill={palette.accent} />
          </g>
        ) : avatarId === 'cyber-lynx' ? (
          <g>
            <polygon points="16,28 20,12 28,22" fill="#f5f3ff" />
            <polygon points="48,28 44,12 36,22" fill="#f5f3ff" />
            <ellipse cx="32" cy="36" rx="15" ry="13" fill="#ede9fe" />
            <rect x="22" y="31" width="7" height="4" rx="2" fill={palette.accent} />
            <rect x="35" y="31" width="7" height="4" rx="2" fill={palette.accent} />
            <path
              d="M28 42 Q32 45 36 42"
              stroke="#4c1d95"
              strokeWidth="2.5"
              fill="none"
              strokeLinecap="round"
            />
          </g>
        ) : avatarId === 'star-falcon' ? (
          <g>
            <path d="M16 32 Q32 12 48 32 Q44 48 32 50 Q20 48 16 32 Z" fill="#f0fdfa" />
            <path
              d="M22 28 L32 23 L42 28"
              stroke="#0f766e"
              strokeWidth="2.5"
              fill="none"
              strokeLinecap="round"
            />
            <circle cx="26" cy="33" r="2.6" fill="#0f172a" />
            <circle cx="38" cy="33" r="2.6" fill="#0f172a" />
            <polygon points="32,36 28,42 36,42" fill={palette.accent} />
          </g>
        ) : (
          <g>
            <polygon points="16,29 20,13 29,22" fill="#fff7ed" />
            <polygon points="48,29 44,13 35,22" fill="#fff7ed" />
            <ellipse cx="32" cy="36" rx="15" ry="13" fill="#ffedd5" />
            <circle cx="26" cy="34" r="2.7" fill="#1e293b" />
            <circle cx="38" cy="34" r="2.7" fill="#1e293b" />
            <polygon points="32,38 29,42 35,42" fill="#1e293b" />
            <circle cx="21" cy="38" r="2.5" fill={palette.accent} opacity="0.7" />
            <circle cx="43" cy="38" r="2.5" fill={palette.accent} opacity="0.7" />
          </g>
        )}
      </svg>
    </span>
  );
}
