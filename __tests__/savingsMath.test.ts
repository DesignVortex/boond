import { describe, expect, test } from 'vitest';
import {
  DEFAULT_GOAL,
  MAX_GOAL,
  MIN_GOAL,
  MIN_GOAL_52_WEEKS,
  TOTAL_DAYS,
  TOTAL_WEEKS,
  buildBoxCsv,
  buildTiles,
  calculateInsights,
  calculateSummary,
  filterTiles,
  formatINR,
  getAllTileAmounts,
  getMilestonePercent,
  getTileAmount,
  pickRandomUntickedDay,
  validateGoal,
} from '../src/utils/savingsMath';

describe('savingsMath amount formula, filters, streaks & exports', () => {
  test('all 100 tile amounts sum to exact goal at minimum, default, and maximum', () => {
    for (const goal of [MIN_GOAL, DEFAULT_GOAL, MAX_GOAL]) {
      const amounts = getAllTileAmounts(goal);
      expect(amounts).toHaveLength(TOTAL_DAYS);
      const sum = amounts.reduce((acc, value) => acc + value, 0);
      expect(sum).toBe(goal);
    }
  });

  test('all 100 tile amounts sum to exact goal across arbitrary goals and rise monotonically', () => {
    for (const goal of [5051, 12345, 75000, 333333, 987654]) {
      const amounts = getAllTileAmounts(goal);
      expect(amounts.reduce((acc, value) => acc + value, 0)).toBe(goal);
      for (let i = 1; i < amounts.length; i += 1) {
        expect(amounts[i]).toBeGreaterThanOrEqual(amounts[i - 1]);
      }
    }
  });

  test('computes expected values at ₹5,050 and ₹2,00,000', () => {
    expect(getTileAmount(MIN_GOAL, 1)).toBe(1);
    expect(getTileAmount(MIN_GOAL, 100)).toBe(100);

    expect(getTileAmount(DEFAULT_GOAL, 1)).toBe(40);
    expect(getTileAmount(DEFAULT_GOAL, 50)).toBe(1980);
    expect(getTileAmount(DEFAULT_GOAL, 100)).toBe(3960);
  });

  test('formats INR values in Indian grouping', () => {
    expect(formatINR(0)).toBe('₹0');
    expect(formatINR(5050)).toBe('₹5,050');
    expect(formatINR(200000)).toBe('₹2,00,000');
    expect(formatINR(1000000)).toBe('₹10,00,000');
  });

  test('validates goal range ₹5,050 to ₹10,00,000', () => {
    expect(validateGoal(5050).valid).toBe(true);
    expect(validateGoal('₹2,00,000')).toEqual({ valid: true, value: 200000 });
    expect(validateGoal(1000000).valid).toBe(true);

    expect(validateGoal(5049).valid).toBe(false);
    expect(validateGoal(1000001).valid).toBe(false);
    expect(validateGoal('abc').valid).toBe(false);
    expect(validateGoal('5050.5').valid).toBe(false);
  });

  test('filters tiles into all, remaining, and saved', () => {
    const tiles = buildTiles(DEFAULT_GOAL, [1, 100], {
      '1': '2026-12-29',
      '100': '2026-12-30',
    });

    expect(filterTiles(tiles, 'all')).toHaveLength(100);
    expect(filterTiles(tiles, 'saved').map((t) => t.day)).toEqual([1, 100]);
    expect(filterTiles(tiles, 'remaining')).toHaveLength(98);
    expect(tiles[0].tickedDate).toBe('2026-12-29');
    expect(tiles[1].tickedDate).toBeNull();
  });

  test('calculates streaks, weekly total, and projected finish date', () => {
    const insights = calculateInsights(
      DEFAULT_GOAL,
      [1, 2, 3, 10],
      {
        '1': '2026-12-20',
        '2': '2026-12-28',
        '3': '2026-12-29',
        '10': '2026-12-30',
      },
      '2026-12-30',
    );

    // Consecutive days: Dec 28, Dec 29, Dec 30
    expect(insights.currentStreak).toBe(3);
    // Saved in last 7 days (Dec 24..Dec 30): day 2 (79) + day 3 (119) + day 10 (396) = 594
    expect(insights.savedThisWeek).toBe(
      getTileAmount(DEFAULT_GOAL, 2) +
        getTileAmount(DEFAULT_GOAL, 3) +
        getTileAmount(DEFAULT_GOAL, 10),
    );
    expect(insights.projectedFinishDate).not.toBeNull();

    // Streak resets if neither today nor yesterday was ticked
    const broken = calculateInsights(
      DEFAULT_GOAL,
      [1],
      { '1': '2026-12-25' },
      '2026-12-30',
    );
    expect(broken.currentStreak).toBe(0);
  });

  test('calculates milestones, summary, completion, and CSV export', () => {
    expect(getMilestonePercent(24)).toBeNull();
    expect(getMilestonePercent(25)).toBe(25);
    expect(getMilestonePercent(50)).toBe(50);
    expect(getMilestonePercent(75)).toBe(75);
    expect(getMilestonePercent(100)).toBe(100);

    const allDays = Array.from({ length: 100 }, (_, i) => i + 1);
    const complete = calculateSummary(DEFAULT_GOAL, allDays);
    expect(complete.isComplete).toBe(true);
    expect(complete.totalSaved).toBe(DEFAULT_GOAL);
    expect(pickRandomUntickedDay(allDays)).toBeNull();

    const csv = buildBoxCsv('Goa "Trip"', MIN_GOAL, [1], { '1': '2026-12-30' });
    const lines = csv.split('\n');
    expect(lines[0]).toBe('Box,Day,Amount_INR,Status,Ticked_Date');
    expect(lines[1]).toBe('"Goa ""Trip""",1,1,Saved,2026-12-30');
    expect(lines[2]).toBe('"Goa ""Trip""",2,2,Remaining,');
    expect(lines).toHaveLength(101);
  });

  test('supports 52-week challenge formula, milestones, bounds, and CSV', () => {
    for (const goal of [MIN_GOAL_52_WEEKS, 52000, DEFAULT_GOAL, MAX_GOAL]) {
      const amounts = getAllTileAmounts(goal, '52_weeks');
      expect(amounts).toHaveLength(TOTAL_WEEKS);
      expect(amounts.reduce((acc, v) => acc + v, 0)).toBe(goal);
      for (let i = 1; i < amounts.length; i += 1) {
        expect(amounts[i]).toBeGreaterThanOrEqual(amounts[i - 1]);
      }
    }

    expect(getTileAmount(MIN_GOAL_52_WEEKS, 1, '52_weeks')).toBe(1);
    expect(getTileAmount(MIN_GOAL_52_WEEKS, 52, '52_weeks')).toBe(52);
    expect(validateGoal(1378, '52_weeks').valid).toBe(true);
    expect(validateGoal(1377, '52_weeks').valid).toBe(false);

    expect(getMilestonePercent(13, '52_weeks')).toBe(25);
    expect(getMilestonePercent(26, '52_weeks')).toBe(50);
    expect(getMilestonePercent(39, '52_weeks')).toBe(75);
    expect(getMilestonePercent(52, '52_weeks')).toBe(100);

    const summary52 = calculateSummary(
      MIN_GOAL_52_WEEKS,
      Array.from({ length: 52 }, (_, i) => i + 1),
      '52_weeks',
    );
    expect(summary52.isComplete).toBe(true);
    expect(summary52.totalSaved).toBe(MIN_GOAL_52_WEEKS);
    expect(summary52.totalDays).toBe(52);

    const csv52 = buildBoxCsv('Weekly Box', MIN_GOAL_52_WEEKS, [1], {}, '52_weeks');
    const lines52 = csv52.split('\n');
    expect(lines52[0]).toBe('Box,Week,Amount_INR,Status,Ticked_Date');
    expect(lines52).toHaveLength(53);
  });
});
