export function formatLimitedBalance(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(value));

  const formatScaled = (divisor: number, suffix: string): string => {
    const scaled = Math.floor((abs / divisor) * 100 + 1e-9) / 100;
    const text = Number(scaled.toFixed(2)).toString();
    return `${sign}${text}${suffix}`;
  };

  if (abs >= 1_000_000_000) {
    return formatScaled(1_000_000_000, 'b');
  }
  if (abs >= 1_000_000) {
    return formatScaled(1_000_000, 'm');
  }
  if (abs >= 1_000) {
    return formatScaled(1_000, 'k');
  }
  return `${sign}${abs}`;
}

export function formatStoredBalanceText(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '∞' || trimmed === '—') return trimmed || '—';
  const cleaned = trimmed.replace(/,/g, '');
  if (/^-?\d+$/.test(cleaned)) {
    return formatLimitedBalance(Number(cleaned));
  }
  return trimmed;
}

export function isNegativeBalanceText(raw: string): boolean {
  const trimmed = raw.trim();
  return trimmed.startsWith('-') && trimmed !== '-' && trimmed !== '—';
}
