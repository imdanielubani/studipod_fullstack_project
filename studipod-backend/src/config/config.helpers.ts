// Small, dependency-free parsers for environment variables.
// Values are read once at startup; every consumer receives already-typed config.

export function readString(name: string, fallback = ''): string {
  return process.env[name]?.trim() ?? fallback;
}

export function readInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number.parseInt(raw, 10);
  if (Number.isNaN(value)) {
    throw new Error(`Environment variable ${name} must be an integer`);
  }
  return value;
}

export function readBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (raw === undefined || raw === '') return fallback;
  return raw === 'true' || raw === '1';
}

export function readList(name: string): readonly string[] {
  return (process.env[name] ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

const DURATION_UNITS_MS: Readonly<Record<string, number>> = {
  ms: 1,
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

/** Parses "500ms", "45s", "10m", "24h" or "30d" into milliseconds. */
export function parseDuration(value: string): number {
  const match = /^(\d+)(ms|s|m|h|d)$/.exec(value.trim());
  const amount = match?.[1];
  const unit = match?.[2];
  if (amount === undefined || unit === undefined) {
    throw new Error(`Invalid duration "${value}". Use a number followed by ms, s, m, h or d.`);
  }
  return Number.parseInt(amount, 10) * (DURATION_UNITS_MS[unit] ?? 1);
}

export function readDuration(name: string, fallback: string): number {
  return parseDuration(readString(name, fallback) || fallback);
}
