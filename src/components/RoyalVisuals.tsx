import { useState } from 'react';
import { Crown, Shield, Snowflake } from 'lucide-react';

export const DEFAULT_LANDING_AVATAR_URL = '/assets/aistudio/IMG-20261211-WA0173_a4579656.jpg';
export const ROYAL_VAULT_HERO_URL = '/assets/aistudio/IMG-20261211-WA0173_a4579656.jpg';
export const ROYAL_GUILD_BANNER_URL = '/src/assets/images/kingdom_elite_winter_1795976655649.jpg';

interface SafeImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  fallbackType?: 'royal' | 'guild' | 'member';
  loading?: 'lazy' | 'eager';
}

export function SafeImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackType = 'member',
  loading = 'lazy',
}: SafeImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasError = Boolean(src && failedSrc === src);

  if (!src || hasError) {
    return (
      <div
        className="w-full h-full flex items-center justify-center bg-[var(--bg-surface-alt)] border border-[var(--border-gold)] text-[var(--text-accent)]"
        aria-label={alt}
      >
        {fallbackType === 'guild' ? (
          <Shield className="w-7 h-7 stroke-[1.5]" />
        ) : (
          <Crown className="w-6 h-6 stroke-[1.5]" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={className}
    />
  );
}

export function GuildCrestAvatar({
  name,
  imageUrl,
  sizeClass = 'w-16 h-16',
}: {
  name: string;
  imageUrl?: string | null;
  sizeClass?: string;
}) {
  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden shrink-0 bg-[var(--bg-surface-alt)] flex items-center justify-center`}
    >
      <SafeImage
        src={imageUrl}
        alt={name}
        fallbackType="guild"
        className="w-full h-full object-cover object-center"
      />
    </div>
  );
}

export function RoyalWordmark({ className = '' }: { className?: string }) {
  return (
    <span
      dir="ltr"
      className={`inline-flex items-center gap-1.5 font-royal tracking-[0.09em] text-[var(--text-gold)] whitespace-nowrap shrink-0 ${className}`}
    >
      <Snowflake className="w-[0.85em] h-[0.85em] text-[var(--text-accent)] shrink-0 opacity-90" />
      <span>ARIVANIA BANK</span>
    </span>
  );
}

const SNOWFLAKE_POSITIONS = [
  { left: '8%', delay: '0s', duration: '15s', size: 4, opacity: 0.35 },
  { left: '22%', delay: '-4s', duration: '18s', size: 3, opacity: 0.28 },
  { left: '39%', delay: '-7s', duration: '20s', size: 4, opacity: 0.32 },
  { left: '56%', delay: '-2s', duration: '16s', size: 3, opacity: 0.3 },
  { left: '74%', delay: '-9s', duration: '19s', size: 4, opacity: 0.34 },
  { left: '90%', delay: '-5s', duration: '17s', size: 3, opacity: 0.25 },
];

export function WinterSnowfall() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden winter-snow-layer"
    >
      {SNOWFLAKE_POSITIONS.map((flake, idx) => (
        <span
          key={idx}
          className="winter-snowflake"
          style={{
            left: flake.left,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            opacity: flake.opacity,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
          }}
        />
      ))}
    </div>
  );
}
