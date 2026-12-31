export const MIN_GOAL = 5050;
export const MIN_GOAL_52_WEEKS = 1378;
export const MAX_GOAL = 1000000;
export const DEFAULT_GOAL = 200000;
export const TOTAL_DAYS = 100;
export const TOTAL_WEEKS = 52;

export type ChallengeMode = '100_days' | '52_weeks';
export type GridFilter = 'all' | 'remaining' | 'saved';

export interface TileItem {
  day: number;
  amount: number;
  ticked: boolean;
  tickedDate: string | null;
}

export interface SavingsSummary {
  mode: ChallengeMode;
  goal: number;
  totalSaved: number;
  amountRemaining: number;
  daysDone: number;
  totalDays: number;
  progressPercent: number;
  isComplete: boolean;
}

export interface SavingsInsights {
  currentStreak: number;
  savedThisWeek: number;
  projectedFinishDate: string | null;
}

export function getTotalPeriods(mode: ChallengeMode = '100_days'): number {
  return mode === '52_weeks' ? TOTAL_WEEKS : TOTAL_DAYS;
}

export function getMinGoalForMode(mode: ChallengeMode = '100_days'): number {
  return mode === '52_weeks' ? MIN_GOAL_52_WEEKS : MIN_GOAL;
}

export function getPeriodLabel(
  mode: ChallengeMode = '100_days',
  plural = false,
): string {
  if (mode === '52_weeks') {
    return plural ? 'weeks' : 'Week';
  }
  return plural ? 'days' : 'Day';
}

export function formatINR(amount: number): string {
  const negative = amount < 0;
  const rounded = Math.round(Math.abs(amount));
  const digits = String(rounded);

  if (digits.length <= 3) {
    return `${negative ? '-' : ''}₹${digits}`;
  }

  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}₹${groupedRest},${lastThree}`;
}

export function validateGoal(
  rawValue: number | string,
  mode: ChallengeMode = '100_days',
): {
  valid: boolean;
  value: number | null;
  error?: string;
} {
  const minGoal = getMinGoalForMode(mode);
  const cleaned =
    typeof rawValue === 'string'
      ? rawValue.replace(/[₹,\s]/g, '').trim()
      : String(rawValue);

  if (!cleaned || !/^\d+$/.test(cleaned)) {
    return {
      valid: false,
      value: null,
      error: `Enter a whole rupee amount between ${formatINR(minGoal)} and ${formatINR(MAX_GOAL)}.`,
    };
  }

  const parsed = Number(cleaned);
  if (!Number.isSafeInteger(parsed) || parsed < minGoal || parsed > MAX_GOAL) {
    return {
      valid: false,
      value: null,
      error: `Goal must be between ${formatINR(minGoal)} and ${formatINR(MAX_GOAL)}.`,
    };
  }

  return { valid: true, value: parsed };
}

/**
 * Computes tile n (1..N) for N=100 (denominator 10100) or N=52 (denominator 2756):
 * amount(n) = round(goal * n * (n + 1) / (N * (N + 1))) - round(goal * n * (n - 1) / (N * (N + 1)))
 */
export function getTileAmount(
  goal: number,
  period: number,
  mode: ChallengeMode = '100_days',
): number {
  const total = getTotalPeriods(mode);
  const minGoal = getMinGoalForMode(mode);
  const denominator = total * (total + 1);

  if (!Number.isInteger(period) || period < 1 || period > total) {
    throw new RangeError(`Period must be an integer between 1 and ${total}.`);
  }
  if (!Number.isInteger(goal) || goal < minGoal || goal > MAX_GOAL) {
    throw new RangeError(
      `Goal must be an integer between ${minGoal} and ${MAX_GOAL}.`,
    );
  }

  const upper = Math.round((goal * period * (period + 1)) / denominator);
  const lower = Math.round((goal * period * (period - 1)) / denominator);
  return upper - lower;
}

export function getAllTileAmounts(
  goal: number,
  mode: ChallengeMode = '100_days',
): number[] {
  const total = getTotalPeriods(mode);
  const amounts: number[] = [];
  for (let period = 1; period <= total; period += 1) {
    amounts.push(getTileAmount(goal, period, mode));
  }
  return amounts;
}

export function normalizeTickedDays(
  days: unknown,
  mode: ChallengeMode = '100_days',
): number[] {
  const total = getTotalPeriods(mode);
  if (!Array.isArray(days)) return [];
  const unique = new Set<number>();
  for (const item of days) {
    if (
      typeof item === 'number' &&
      Number.isInteger(item) &&
      item >= 1 &&
      item <= total
    ) {
      unique.add(item);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

export function getLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function normalizeTickDates(
  rawDates: unknown,
  validTickedDays: number[],
): Record<string, string> {
  if (typeof rawDates !== 'object' || rawDates === null || Array.isArray(rawDates)) {
    return {};
  }
  const validSet = new Set(validTickedDays);
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(rawDates as Record<string, unknown>)) {
    const dayNum = Number(key);
    if (Number.isInteger(dayNum) && validSet.has(dayNum) && isValidIsoDate(val)) {
      out[String(dayNum)] = val;
    }
  }
  return out;
}

export function buildTiles(
  goal: number,
  tickedDays: number[],
  tickDates: Record<string, string> = {},
  mode: ChallengeMode = '100_days',
): TileItem[] {
  const total = getTotalPeriods(mode);
  const tickedSet = new Set(normalizeTickedDays(tickedDays, mode));
  const tiles: TileItem[] = [];
  for (let period = 1; period <= total; period += 1) {
    const ticked = tickedSet.has(period);
    tiles.push({
      day: period,
      amount: getTileAmount(goal, period, mode),
      ticked,
      tickedDate: ticked ? tickDates[String(period)] ?? null : null,
    });
  }
  return tiles;
}

export function filterTiles(tiles: TileItem[], filter: GridFilter): TileItem[] {
  if (filter === 'saved') return tiles.filter((t) => t.ticked);
  if (filter === 'remaining') return tiles.filter((t) => !t.ticked);
  return tiles;
}

export function calculateSummary(
  goal: number,
  tickedDays: number[],
  mode: ChallengeMode = '100_days',
): SavingsSummary {
  const totalDays = getTotalPeriods(mode);
  const normalized = normalizeTickedDays(tickedDays, mode);
  const totalSaved = normalized.reduce(
    (sum, period) => sum + getTileAmount(goal, period, mode),
    0,
  );
  const amountRemaining = Math.max(0, goal - totalSaved);
  const daysDone = normalized.length;
  return {
    mode,
    goal,
    totalSaved,
    amountRemaining,
    daysDone,
    totalDays,
    progressPercent: Math.round((daysDone / totalDays) * 100),
    isComplete: daysDone === totalDays,
  };
}

export function calculateInsights(
  goal: number,
  tickedDays: number[],
  tickDates: Record<string, string>,
  todayIso: string = getLocalIsoDate(),
  mode: ChallengeMode = '100_days',
): SavingsInsights {
  const totalPeriods = getTotalPeriods(mode);
  const normalized = normalizeTickedDays(tickedDays, mode);
  if (normalized.length === 0) {
    return {
      currentStreak: 0,
      savedThisWeek: 0,
      projectedFinishDate: null,
    };
  }

  const uniqueDates = new Set<string>();
  const weekCutoff = shiftIsoDate(todayIso, -6);
  let savedThisWeek = 0;

  for (const period of normalized) {
    const dateStr = tickDates[String(period)];
    if (dateStr && isValidIsoDate(dateStr)) {
      uniqueDates.add(dateStr);
      if (dateStr >= weekCutoff && dateStr <= todayIso) {
        savedThisWeek += getTileAmount(goal, period, mode);
      }
    }
  }

  let currentStreak = 0;
  if (uniqueDates.size > 0) {
    let cursor = uniqueDates.has(todayIso)
      ? todayIso
      : uniqueDates.has(shiftIsoDate(todayIso, -1))
        ? shiftIsoDate(todayIso, -1)
        : '';

    while (cursor && uniqueDates.has(cursor)) {
      currentStreak += 1;
      cursor = shiftIsoDate(cursor, -1);
    }
  }

  let projectedFinishDate: string | null = null;
  if (normalized.length === totalPeriods) {
    projectedFinishDate = 'Completed';
  } else if (uniqueDates.size > 0) {
    const sortedDates = Array.from(uniqueDates).sort();
    const firstDate = sortedDates[0];
    const elapsedDays = Math.max(
      1,
      Math.round(
        (Date.parse(`${todayIso}T00:00:00Z`) - Date.parse(`${firstDate}T00:00:00Z`)) /
          86400000,
      ) + 1,
    );
    const remainingPeriods = totalPeriods - normalized.length;
    if (mode === '52_weeks') {
      const elapsedWeeks = Math.max(1, Math.ceil(elapsedDays / 7));
      const pacePerWeek = normalized.length / elapsedWeeks;
      const weeksToFinish = Math.max(1, Math.ceil(remainingPeriods / Math.max(pacePerWeek, 0.25)));
      projectedFinishDate = formatShortDate(shiftIsoDate(todayIso, weeksToFinish * 7));
    } else {
      const pacePerDay = normalized.length / elapsedDays;
      const daysToFinish = Math.max(1, Math.ceil(remainingPeriods / Math.max(pacePerDay, 0.2)));
      projectedFinishDate = formatShortDate(shiftIsoDate(todayIso, daysToFinish));
    }
  }

  return {
    currentStreak,
    savedThisWeek,
    projectedFinishDate,
  };
}

export function pickRandomUntickedDay(
  tickedDays: number[],
  randomFn: () => number = Math.random,
  mode: ChallengeMode = '100_days',
): number | null {
  const total = getTotalPeriods(mode);
  const tickedSet = new Set(normalizeTickedDays(tickedDays, mode));
  const unticked: number[] = [];
  for (let period = 1; period <= total; period += 1) {
    if (!tickedSet.has(period)) {
      unticked.push(period);
    }
  }
  if (unticked.length === 0) return null;
  const idx = Math.min(unticked.length - 1, Math.floor(randomFn() * unticked.length));
  return unticked[idx];
}

export function getMilestonePercent(
  doneCount: number,
  mode: ChallengeMode = '100_days',
): 25 | 50 | 75 | 100 | null {
  if (mode === '52_weeks') {
    if (doneCount === 13) return 25;
    if (doneCount === 26) return 50;
    if (doneCount === 39) return 75;
    if (doneCount === 52) return 100;
    return null;
  }
  if (doneCount === 25 || doneCount === 50 || doneCount === 75 || doneCount === 100) {
    return doneCount;
  }
  return null;
}

export function buildBoxCsv(
  boxName: string,
  goal: number,
  tickedDays: number[],
  tickDates: Record<string, string>,
  mode: ChallengeMode = '100_days',
): string {
  const tiles = buildTiles(goal, tickedDays, tickDates, mode);
  const safeBoxName = `"${boxName.replace(/"/g, '""')}"`;
  const headerPeriod = mode === '52_weeks' ? 'Week' : 'Day';
  const lines = [`Box,${headerPeriod},Amount_INR,Status,Ticked_Date`];
  for (const tile of tiles) {
    lines.push(
      `${safeBoxName},${tile.day},${tile.amount},${tile.ticked ? 'Saved' : 'Remaining'},${
        tile.tickedDate ?? ''
      }`,
    );
  }
  return lines.join('\n');
}
