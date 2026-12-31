import { describe, expect, test } from 'vitest';
import { DEFAULT_GOAL } from '../src/utils/savingsMath';
import {
  BOXES_STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  StorageAdapter,
  createBox,
  exportBackupJson,
  loadAppState,
  parseBackupJson,
  saveAppState,
} from '../src/utils/storage';

function createMemoryStorage(initial: Record<string, string> = {}): StorageAdapter {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key) {
      return store.get(key) ?? null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
  };
}

describe('localStorage multi-box saving, loading & backup', () => {
  test('returns default single box when nothing is saved', () => {
    const storage = createMemoryStorage();
    const result = loadAppState(storage);
    expect(result.recoveredFromCorruption).toBe(false);
    expect(result.state.boxes).toHaveLength(1);
    expect(result.state.boxes[0].goal).toBe(DEFAULT_GOAL);
    expect(result.state.boxes[0].tickedDays).toEqual([]);
  });

  test('migrates legacy v1 single-box state cleanly', () => {
    const storage = createMemoryStorage({
      [LEGACY_STORAGE_KEY]: JSON.stringify({
        goal: 150000,
        tickedDays: [1, 5, 10],
      }),
    });

    const loaded = loadAppState(storage);
    expect(loaded.recoveredFromCorruption).toBe(false);
    expect(loaded.state.boxes).toHaveLength(1);
    expect(loaded.state.boxes[0].goal).toBe(150000);
    expect(loaded.state.boxes[0].tickedDays).toEqual([1, 5, 10]);
  });

  test('saves and loads multiple boxes with normalized ticked days & dates', () => {
    const storage = createMemoryStorage();
    const box1 = createBox({
      id: 'box-1',
      name: 'Emergency Fund',
      goal: 200000,
      tickedDays: [10, 2, 10],
      tickDates: { '2': '2026-12-29', '10': '2026-12-30', '99': '2026-12-30' },
    });
    const box2 = createBox({
      id: 'box-2',
      name: 'Travel Box',
      goal: 50500,
      tickedDays: [1],
      tickDates: { '1': '2026-12-30' },
    });

    const ok = saveAppState(
      { version: 2, activeBoxId: 'box-2', boxes: [box1, box2] },
      storage,
    );
    expect(ok).toBe(true);

    const loaded = loadAppState(storage);
    expect(loaded.recoveredFromCorruption).toBe(false);
    expect(loaded.state.activeBoxId).toBe('box-2');
    expect(loaded.state.boxes).toHaveLength(2);
    expect(loaded.state.boxes[0].tickedDays).toEqual([2, 10]);
    expect(loaded.state.boxes[0].tickDates).toEqual({
      '2': '2026-12-29',
      '10': '2026-12-30',
    });
  });

  test('exports and imports JSON backups safely', () => {
    const box = createBox({
      id: 'box-goa',
      name: 'Goa Trip',
      goal: 100000,
      tickedDays: [4, 8],
      tickDates: { '4': '2026-12-28', '8': '2026-12-30' },
    });

    const json = exportBackupJson({
      version: 2,
      activeBoxId: 'box-goa',
      boxes: [box],
    });

    const parsed = parseBackupJson(json);
    expect(parsed.ok).toBe(true);
    expect(parsed.state?.boxes[0].name).toBe('Goa Trip');
    expect(parsed.state?.boxes[0].tickedDays).toEqual([4, 8]);

    expect(parseBackupJson('{bad').ok).toBe(false);
    expect(parseBackupJson('{"foo": 1}').ok).toBe(false);
  });

  test('recovers safely from corrupted JSON and invalid entries', () => {
    const badJson = createMemoryStorage({
      [BOXES_STORAGE_KEY]: '{not-valid-json',
    });
    const loaded1 = loadAppState(badJson);
    expect(loaded1.recoveredFromCorruption).toBe(true);
    expect(loaded1.state.boxes[0].goal).toBe(DEFAULT_GOAL);

    const badFields = createMemoryStorage({
      [BOXES_STORAGE_KEY]: JSON.stringify({
        activeBoxId: 'missing',
        boxes: [
          null,
          {
            id: 'b1',
            name: 'Valid',
            goal: 100,
            tickedDays: [-1, 5, 102, 'x'],
            tickDates: { '5': 'not-a-date' },
          },
        ],
      }),
    });
    const loaded2 = loadAppState(badFields);
    expect(loaded2.recoveredFromCorruption).toBe(true);
    expect(loaded2.state.activeBoxId).toBe('b1');
    expect(loaded2.state.boxes[0].goal).toBe(DEFAULT_GOAL);
    expect(loaded2.state.boxes[0].tickedDays).toEqual([5]);
    expect(loaded2.state.boxes[0].tickDates).toEqual({});
  });

  test('handles throwing storage adapters gracefully', () => {
    const brokenStorage: StorageAdapter = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
    };

    const loaded = loadAppState(brokenStorage);
    expect(loaded.recoveredFromCorruption).toBe(true);
    expect(
      saveAppState(
        {
          version: 2,
          activeBoxId: 'box-default',
          boxes: [createBox({ id: 'box-default' })],
        },
        brokenStorage,
      ),
    ).toBe(false);
  });

  test('persists 52_weeks mode and clamps out-of-range period ticks', () => {
    const storage = createMemoryStorage();
    const box52 = createBox({
      id: 'box-52',
      name: '52 Week Fund',
      mode: '52_weeks',
      goal: 1378,
      tickedDays: [1, 52, 53, 99],
      tickDates: { '1': '2026-12-30', '52': '2026-12-31', '99': '2026-12-31' },
    });

    saveAppState(
      { version: 2, activeBoxId: 'box-52', boxes: [box52] },
      storage,
    );

    const loaded = loadAppState(storage);
    expect(loaded.state.boxes[0].mode).toBe('52_weeks');
    expect(loaded.state.boxes[0].goal).toBe(1378);
    expect(loaded.state.boxes[0].tickedDays).toEqual([1, 52]);
    expect(loaded.state.boxes[0].tickDates).toEqual({
      '1': '2026-12-30',
      '52': '2026-12-31',
    });
  });

  test('preserves and sanitizes current vs previous goal status', () => {
    const storage = createMemoryStorage();
    const active = createBox({
      id: 'curr-1',
      name: 'Current Bike Fund',
      status: 'active',
    });
    const completed = createBox({
      id: 'prev-1',
      name: 'Finished Laptop Fund',
      status: 'completed',
      completedAt: '2026-12-30T10:00:00.000Z',
    });
    const archived = createBox({
      id: 'prev-2',
      name: 'Old Travel Fund',
      status: 'archived',
    });

    saveAppState(
      { version: 2, activeBoxId: 'curr-1', boxes: [active, completed, archived] },
      storage,
    );

    const loaded = loadAppState(storage);
    expect(loaded.state.boxes.map((b) => b.status)).toEqual([
      'active',
      'completed',
      'archived',
    ]);
    expect(loaded.state.boxes[1].completedAt).toBe('2026-12-30T10:00:00.000Z');
  });
});
