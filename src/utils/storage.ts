import {
  ChallengeMode,
  DEFAULT_GOAL,
  MAX_GOAL,
  getMinGoalForMode,
  normalizeTickDates,
  normalizeTickedDays,
} from './savingsMath';

export const LEGACY_STORAGE_KEY = 'savings_challenge_v1';
export const BOXES_STORAGE_KEY = 'savings_challenge_boxes_v2';
export const THEME_STORAGE_KEY = 'savings_challenge_theme_v1';
export const MAX_BOX_NAME_LENGTH = 40;

export type BoxStatus = 'active' | 'completed' | 'archived';

export interface SavingsBox {
  id: string;
  name: string;
  mode: ChallengeMode;
  goal: number;
  status: BoxStatus;
  tickedDays: number[];
  tickDates: Record<string, string>;
  completedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface PersistedAppState {
  version: 2;
  activeBoxId: string;
  boxes: SavingsBox[];
}

export type ThemeMode = 'light' | 'dark';

export interface StorageAdapter {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

function getDefaultStorage(): StorageAdapter | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function getUserStorageKey(userId: string): string {
  return `savings_challenge_user_${userId}`;
}

export function normalizeMode(rawMode: unknown): ChallengeMode {
  return rawMode === '52_weeks' ? '52_weeks' : '100_days';
}

export function normalizeStatus(rawStatus: unknown): BoxStatus {
  if (rawStatus === 'completed' || rawStatus === 'archived') {
    return rawStatus;
  }
  return 'active';
}

export function createBox(
  params: {
    id?: string;
    name?: string;
    mode?: ChallengeMode;
    goal?: number;
    status?: BoxStatus;
    tickedDays?: number[];
    tickDates?: Record<string, string>;
    completedAt?: string | null;
    createdAt?: string;
    updatedAt?: string;
  } = {},
): SavingsBox {
  const mode = normalizeMode(params.mode);
  const status = normalizeStatus(params.status);
  const minGoal = getMinGoalForMode(mode);
  const goal =
    typeof params.goal === 'number' &&
    Number.isInteger(params.goal) &&
    params.goal >= minGoal &&
    params.goal <= MAX_GOAL
      ? params.goal
      : DEFAULT_GOAL;
  const tickedDays = normalizeTickedDays(params.tickedDays ?? [], mode);
  const tickDates = normalizeTickDates(params.tickDates ?? {}, tickedDays);
  const rawName = typeof params.name === 'string' ? params.name.trim() : '';
  const name = rawName
    ? rawName.slice(0, MAX_BOX_NAME_LENGTH)
    : 'Main Savings Box';
  const id =
    typeof params.id === 'string' && params.id.trim()
      ? params.id.trim()
      : `box-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return {
    id,
    name,
    mode,
    goal,
    status,
    tickedDays,
    tickDates,
    completedAt:
      typeof params.completedAt === 'string' && params.completedAt
        ? params.completedAt
        : null,
    createdAt:
      typeof params.createdAt === 'string' && params.createdAt
        ? params.createdAt
        : new Date().toISOString(),
    updatedAt:
      typeof params.updatedAt === 'string' && params.updatedAt
        ? params.updatedAt
        : undefined,
  };
}

export function createDefaultAppState(): PersistedAppState {
  const defaultBox = createBox({
    id: 'box-default',
    name: 'Main Savings Box',
    mode: '100_days',
    status: 'active',
  });
  return {
    version: 2,
    activeBoxId: defaultBox.id,
    boxes: [defaultBox],
  };
}

function sanitizeBox(raw: unknown, fallbackIndex: number): SavingsBox | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const rec = raw as Record<string, unknown>;
  const mode = normalizeMode(rec.mode);
  const status = normalizeStatus(rec.status);
  const minGoal = getMinGoalForMode(mode);
  const tickedDays = normalizeTickedDays(rec.tickedDays, mode);
  const tickDates = normalizeTickDates(rec.tickDates, tickedDays);
  const rawGoal = rec.goal;
  const goal =
    typeof rawGoal === 'number' &&
    Number.isInteger(rawGoal) &&
    rawGoal >= minGoal &&
    rawGoal <= MAX_GOAL
      ? rawGoal
      : DEFAULT_GOAL;

  const id =
    typeof rec.id === 'string' && rec.id.trim()
      ? rec.id.trim()
      : `box-${fallbackIndex + 1}`;
  const rawName = typeof rec.name === 'string' ? rec.name.trim() : '';
  const name = rawName
    ? rawName.slice(0, MAX_BOX_NAME_LENGTH)
    : `Savings Box ${fallbackIndex + 1}`;

  return {
    id,
    name,
    mode,
    goal,
    status,
    tickedDays,
    tickDates,
    completedAt:
      typeof rec.completedAt === 'string' && rec.completedAt
        ? rec.completedAt
        : null,
    createdAt:
      typeof rec.createdAt === 'string' && rec.createdAt
        ? rec.createdAt
        : new Date().toISOString(),
    updatedAt:
      typeof rec.updatedAt === 'string' && rec.updatedAt
        ? rec.updatedAt
        : undefined,
  };
}

export function sanitizeAppState(raw: unknown): {
  state: PersistedAppState;
  wasModified: boolean;
} {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { state: createDefaultAppState(), wasModified: true };
  }

  const record = raw as Record<string, unknown>;

  if (!Array.isArray(record.boxes) && ('goal' in record || 'tickedDays' in record)) {
    const mode = normalizeMode(record.mode);
    const minGoal = getMinGoalForMode(mode);
    const goalOk =
      typeof record.goal === 'number' &&
      Number.isInteger(record.goal) &&
      record.goal >= minGoal &&
      record.goal <= MAX_GOAL;
    const ticksOk =
      record.tickedDays === undefined || Array.isArray(record.tickedDays);
    const box = createBox({
      id: 'box-default',
      name: 'Main Savings Box',
      mode,
      goal: typeof record.goal === 'number' ? record.goal : DEFAULT_GOAL,
      status: 'active',
      tickedDays: Array.isArray(record.tickedDays) ? (record.tickedDays as number[]) : [],
      tickDates:
        typeof record.tickDates === 'object' && record.tickDates !== null
          ? (record.tickDates as Record<string, string>)
          : {},
    });
    return {
      state: { version: 2, activeBoxId: box.id, boxes: [box] },
      wasModified: !goalOk || !ticksOk,
    };
  }

  if (!Array.isArray(record.boxes) || record.boxes.length === 0) {
    return { state: createDefaultAppState(), wasModified: true };
  }

  const seenIds = new Set<string>();
  const boxes: SavingsBox[] = [];
  let hadInvalidEntry = false;

  record.boxes.forEach((item, index) => {
    const clean = sanitizeBox(item, index);
    if (!clean) {
      hadInvalidEntry = true;
      return;
    }
    let uniqueId = clean.id;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${clean.id}-${boxes.length + 1}`;
      hadInvalidEntry = true;
    }
    seenIds.add(uniqueId);
    boxes.push({ ...clean, id: uniqueId });
  });

  if (boxes.length === 0) {
    return { state: createDefaultAppState(), wasModified: true };
  }

  const activeBoxes = boxes.filter((b) => b.status === 'active');
  const activeBoxId =
    typeof record.activeBoxId === 'string' && seenIds.has(record.activeBoxId)
      ? record.activeBoxId
      : (activeBoxes[0]?.id ?? boxes[0].id);

  return {
    state: {
      version: 2,
      activeBoxId,
      boxes,
    },
    wasModified: hadInvalidEntry,
  };
}

export function loadAppState(
  storage: StorageAdapter | null = getDefaultStorage(),
  storageKey: string = BOXES_STORAGE_KEY,
): { state: PersistedAppState; recoveredFromCorruption: boolean } {
  if (!storage) {
    return { state: createDefaultAppState(), recoveredFromCorruption: false };
  }

  try {
    const raw = storage.getItem(storageKey);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      const { state, wasModified } = sanitizeAppState(parsed);
      return { state, recoveredFromCorruption: wasModified };
    }

    if (storageKey === BOXES_STORAGE_KEY) {
      const v1Raw = storage.getItem(LEGACY_STORAGE_KEY);
      if (v1Raw) {
        const parsed: unknown = JSON.parse(v1Raw);
        const { state, wasModified } = sanitizeAppState(parsed);
        return { state, recoveredFromCorruption: wasModified };
      }
    }

    return { state: createDefaultAppState(), recoveredFromCorruption: false };
  } catch {
    return { state: createDefaultAppState(), recoveredFromCorruption: true };
  }
}

export function hasLegacyGuestBoxes(
  storage: StorageAdapter | null = getDefaultStorage(),
): SavingsBox[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(BOXES_STORAGE_KEY) ?? storage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    const { state } = sanitizeAppState(parsed);
    return state.boxes.filter((b) => b.tickedDays.length > 0 || b.name !== 'Main Savings Box');
  } catch {
    return [];
  }
}

export function saveAppState(
  state: PersistedAppState,
  storage: StorageAdapter | null = getDefaultStorage(),
  storageKey: string = BOXES_STORAGE_KEY,
): boolean {
  if (!storage) return false;
  try {
    const { state: clean } = sanitizeAppState(state);
    storage.setItem(storageKey, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

export function exportBackupJson(state: PersistedAppState): string {
  const { state: clean } = sanitizeAppState(state);
  return JSON.stringify(
    {
      app: '100-day-money-saving-challenge',
      exportedAt: new Date().toISOString(),
      ...clean,
    },
    null,
    2,
  );
}

export function parseBackupJson(jsonText: string): {
  ok: boolean;
  state?: PersistedAppState;
  error?: string;
} {
  try {
    const parsed: unknown = JSON.parse(jsonText);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { ok: false, error: 'Backup file must contain a valid JSON object.' };
    }
    const rec = parsed as Record<string, unknown>;
    const hasBoxes = Array.isArray(rec.boxes) && rec.boxes.length > 0;
    const hasLegacy = typeof rec.goal === 'number' || Array.isArray(rec.tickedDays);
    if (!hasBoxes && !hasLegacy) {
      return { ok: false, error: 'No valid savings boxes found in this backup file.' };
    }
    const { state } = sanitizeAppState(parsed);
    return { ok: true, state };
  } catch {
    return { ok: false, error: 'Could not read backup file. Make sure it is valid JSON.' };
  }
}

export function loadThemePreference(
  storage: StorageAdapter | null = getDefaultStorage(),
): ThemeMode {
  try {
    const saved = storage?.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
  } catch {
    // Fall back to light mode.
  }
  return 'light';
}

export function saveThemePreference(
  mode: ThemeMode,
  storage: StorageAdapter | null = getDefaultStorage(),
): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota errors.
  }
}
