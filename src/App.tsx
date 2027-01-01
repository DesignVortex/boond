import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccountView } from './components/AccountView';
import { AuthScreen } from './components/AuthScreen';
import { BackupModal } from './components/BackupModal';
import { BoondLogo } from './components/BoondLogo';
import { ConfirmDialog } from './components/ConfirmDialog';
import { GoalSettingsView } from './components/GoalSettingsView';
import { HomeSavingsBox } from './components/HomeSavingsBox';
import { SavingsGridSheet } from './components/SavingsGridSheet';
import {
  createUserBox,
  deleteUserBox,
  fetchUserBoxes,
  importUserBoxes,
  updateUserBox,
} from './utils/apiClient';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './utils/supabaseClient';
import {
  ChallengeMode,
  GridFilter,
  buildTiles,
  calculateInsights,
  calculateSummary,
  formatINR,
  getLocalIsoDate,
  getMilestonePercent,
  getPeriodLabel,
  getTotalPeriods,
  normalizeTickDates,
  normalizeTickedDays,
  pickRandomUntickedDay,
} from './utils/savingsMath';
import {
  PersistedAppState,
  SavingsBox,
  ThemeMode,
  createBox,
  createDefaultAppState,
  getUserStorageKey,
  hasLegacyGuestBoxes,
  loadAppState,
  loadThemePreference,
  saveAppState,
  saveThemePreference,
} from './utils/storage';

type AppScreen = 'home' | 'goal_settings' | 'account';
type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline';

type PendingDialog =
  | { type: 'start_over' }
  | {
      type: 'recalc_settings';
      boxId: string;
      name: string;
      mode: ChallengeMode;
      goal: number;
    }
  | { type: 'delete_previous_box'; box: SavingsBox }
  | null;

function getUserInitials(name?: string | null, email?: string | null): string {
  const cleanName = (name ?? '').trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return cleanName.slice(0, 2).toUpperCase();
  }
  const cleanEmail = (email ?? '').trim();
  return cleanEmail ? cleanEmail.slice(0, 2).toUpperCase() : 'SB';
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionPending, setSessionPending] = useState(true);

  const refetchSession = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    setSession(data.session ?? null);
    setSessionPending(false);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) {
        setSession(data.session ?? null);
        setSessionPending(false);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession);
        setSessionPending(false);
      }
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const user = session?.user
    ? {
        id: session.user.id,
        email: session.user.email ?? '',
        name:
          (typeof session.user.user_metadata?.name === 'string' &&
            session.user.user_metadata.name) ||
          (typeof session.user.user_metadata?.full_name === 'string' &&
            session.user.user_metadata.full_name) ||
          session.user.email?.split('@')[0] ||
          'Saver',
      }
    : null;

  const [appState, setAppState] = useState<PersistedAppState>(() =>
    createDefaultAppState(),
  );
  const [screen, setScreen] = useState<AppScreen>('home');
  const [boxesLoading, setBoxesLoading] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [legacyGuestBoxes, setLegacyGuestBoxes] = useState<SavingsBox[]>([]);

  const [pickedDay, setPickedDay] = useState<number | null>(null);
  const [hoppingDay, setHoppingDay] = useState<number | null>(null);
  const [isPickingAnimation, setIsPickingAnimation] = useState(false);
  const [justSavedDay, setJustSavedDay] = useState<number | null>(null);

  const [gridFilter, setGridFilter] = useState<GridFilter>('all');
  const [gridSheetOpen, setGridSheetOpen] = useState(false);
  const [inspectedPreviousBox, setInspectedPreviousBox] = useState<SavingsBox | null>(
    null,
  );
  const [backupOpen, setBackupOpen] = useState(false);
  const [pendingDialog, setPendingDialog] = useState<PendingDialog>(null);
  const [milestone, setMilestone] = useState<25 | 50 | 75 | 100 | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => loadThemePreference());

  const sheetTileRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const hopTimerRef = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#16041f' : '#f6edfa');
    }
    saveThemePreference(theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      if (hopTimerRef.current !== null) {
        window.clearTimeout(hopTimerRef.current);
      }
    };
  }, []);

  const userStorageKey = user ? getUserStorageKey(user.id) : null;

  const loadUserBoxesFromCloud = useCallback(async (userId: string) => {
    const key = getUserStorageKey(userId);
    const cached = loadAppState(undefined, key);
    setAppState(cached.state);
    setBoxesLoading(true);
    setSyncStatus('syncing');

    try {
      let remoteBoxes = await fetchUserBoxes();
      if (remoteBoxes.length === 0) {
        const starter = createBox({
          id: `box-${userId.slice(0, 8)}-main`,
          name: 'Main Savings Box',
          mode: '100_days',
          status: 'active',
        });
        const created = await createUserBox(starter);
        remoteBoxes = [created];
      }

      const activeBoxes = remoteBoxes.filter((b) => b.status === 'active');
      const nextState: PersistedAppState = {
        version: 2,
        activeBoxId: activeBoxes[0]?.id ?? remoteBoxes[0]?.id ?? '',
        boxes: remoteBoxes,
      };
      setAppState(nextState);
      saveAppState(nextState, undefined, key);
      setSyncStatus('synced');
      setLegacyGuestBoxes(hasLegacyGuestBoxes());
    } catch {
      setSyncStatus('offline');
    } finally {
      setBoxesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setAppState(createDefaultAppState());
      setScreen('home');
      setPickedDay(null);
      setHoppingDay(null);
      setJustSavedDay(null);
      setMilestone(null);
      setInspectedPreviousBox(null);
      setLegacyGuestBoxes([]);
      return;
    }
    void loadUserBoxesFromCloud(user.id);
  }, [user?.id, loadUserBoxesFromCloud]);

  useEffect(() => {
    if (!userStorageKey) return;
    saveAppState(appState, undefined, userStorageKey);
  }, [appState, userStorageKey]);

  useEffect(() => {
    if (!milestone) return;
    const timer = window.setTimeout(() => setMilestone(null), 6000);
    return () => window.clearTimeout(timer);
  }, [milestone]);

  useEffect(() => {
    if (!gridSheetOpen || pickedDay === null || inspectedPreviousBox) return;
    const timer = window.setTimeout(() => {
      const el = sheetTileRefs.current[pickedDay];
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [gridSheetOpen, pickedDay, inspectedPreviousBox]);

  const activeBoxes = useMemo(
    () => appState.boxes.filter((b) => b.status === 'active'),
    [appState.boxes],
  );
  const previousBoxes = useMemo(
    () => appState.boxes.filter((b) => b.status !== 'active'),
    [appState.boxes],
  );

  const activeBox = useMemo(
    () =>
      activeBoxes.find((b) => b.id === appState.activeBoxId) ??
      activeBoxes[0] ??
      null,
    [activeBoxes, appState.activeBoxId],
  );

  const syncUpdatedBox = (box: SavingsBox) => {
    setSyncStatus('syncing');
    void updateUserBox(box)
      .then(() => setSyncStatus('synced'))
      .catch(() => setSyncStatus('offline'));
  };

  const updateBoxById = (
    boxId: string,
    updater: (box: SavingsBox) => SavingsBox,
    syncToCloud = true,
  ) => {
    const existingBox = appState.boxes.find((box) => box.id === boxId);
    if (!existingBox) return;
    const updatedBox = updater(existingBox);

    setAppState((prev) => {
      const nextBoxes = prev.boxes.map((box) =>
        box.id === boxId ? updatedBox : box,
      );
      const nextActive = nextBoxes.filter((b) => b.status === 'active');
      const nextActiveId = nextActive.some((b) => b.id === prev.activeBoxId)
        ? prev.activeBoxId
        : (nextActive[0]?.id ?? '');
      return {
        ...prev,
        activeBoxId: nextActiveId,
        boxes: nextBoxes,
      };
    });

    if (syncToCloud) {
      syncUpdatedBox(updatedBox);
    }
  };

  const tiles = useMemo(
    () =>
      activeBox
        ? buildTiles(
            activeBox.goal,
            activeBox.tickedDays,
            activeBox.tickDates,
            activeBox.mode,
          )
        : [],
    [activeBox],
  );
  const summary = useMemo(
    () =>
      activeBox
        ? calculateSummary(activeBox.goal, activeBox.tickedDays, activeBox.mode)
        : null,
    [activeBox],
  );
  const insights = useMemo(
    () =>
      activeBox
        ? calculateInsights(
            activeBox.goal,
            activeBox.tickedDays,
            activeBox.tickDates,
            getLocalIsoDate(),
            activeBox.mode,
          )
        : null,
    [activeBox],
  );

  const sheetBox = inspectedPreviousBox ?? activeBox;
  const sheetTiles = useMemo(
    () =>
      sheetBox
        ? buildTiles(
            sheetBox.goal,
            sheetBox.tickedDays,
            sheetBox.tickDates,
            sheetBox.mode,
          )
        : [],
    [sheetBox],
  );
  const sheetSummary = useMemo(
    () =>
      sheetBox
        ? calculateSummary(sheetBox.goal, sheetBox.tickedDays, sheetBox.mode)
        : null,
    [sheetBox],
  );

  const handleToggleTile = (day: number) => {
    if (!activeBox) return;
    const wasTicked = activeBox.tickedDays.includes(day);
    const todayIso = getLocalIsoDate();
    const nextCount = wasTicked
      ? activeBox.tickedDays.length - 1
      : activeBox.tickedDays.length + 1;

    if (pickedDay === day && !wasTicked) {
      setPickedDay(null);
      setJustSavedDay(day);
    } else if (justSavedDay === day && wasTicked) {
      setJustSavedDay(null);
    }

    updateBoxById(activeBox.id, (box) => {
      const set = new Set(box.tickedDays);
      const nextDates = { ...box.tickDates };
      if (wasTicked) {
        set.delete(day);
        delete nextDates[String(day)];
      } else {
        set.add(day);
        nextDates[String(day)] = todayIso;
      }
      return {
        ...box,
        tickedDays: normalizeTickedDays(Array.from(set), box.mode),
        tickDates: nextDates,
      };
    });

    if (!wasTicked) {
      const reached = getMilestonePercent(nextCount, activeBox.mode);
      if (reached) {
        setMilestone(reached);
      }
    }
  };

  const handlePickToday = () => {
    if (!activeBox || isPickingAnimation) return;
    const totalPeriods = getTotalPeriods(activeBox.mode);
    const tickedSet = new Set(activeBox.tickedDays);
    const unticked: number[] = [];
    for (let i = 1; i <= totalPeriods; i += 1) {
      if (!tickedSet.has(i)) unticked.push(i);
    }
    if (unticked.length === 0) return;

    const finalPick = pickRandomUntickedDay(
      activeBox.tickedDays,
      Math.random,
      activeBox.mode,
    );
    if (finalPick === null) return;

    setJustSavedDay(null);
    if (gridFilter === 'saved') {
      setGridFilter('remaining');
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || gridSheetOpen || unticked.length === 1) {
      setPickedDay(finalPick);
      setHoppingDay(null);
      return;
    }

    setIsPickingAnimation(true);
    let hops = 9;
    const stepHop = () => {
      if (hops <= 0) {
        setHoppingDay(null);
        setPickedDay(finalPick);
        setIsPickingAnimation(false);
        return;
      }
      const randomCandidate = unticked[Math.floor(Math.random() * unticked.length)];
      setHoppingDay(randomCandidate);
      const delay = 60 + (9 - hops) * 14;
      hops -= 1;
      hopTimerRef.current = window.setTimeout(stepHop, delay);
    };
    stepHop();
  };

  const handleMarkPickedSaved = () => {
    if (pickedDay === null) return;
    handleToggleTile(pickedDay);
  };

  const handleUndoLastSaved = () => {
    if (justSavedDay === null) return;
    handleToggleTile(justSavedDay);
  };

  const handleCreateBox = async (
    name: string,
    goal: number,
    mode: ChallengeMode,
  ) => {
    const draft = createBox({ name, goal, mode, status: 'active' });
    setAppState((prev) => ({
      ...prev,
      activeBoxId: draft.id,
      boxes: [...prev.boxes, draft],
    }));
    setPickedDay(null);
    setJustSavedDay(null);
    setGridFilter('all');
    setScreen('home');

    setSyncStatus('syncing');
    try {
      const created = await createUserBox(draft);
      setAppState((prev) => ({
        ...prev,
        activeBoxId: prev.activeBoxId === draft.id ? created.id : prev.activeBoxId,
        boxes: prev.boxes.map((b) => (b.id === draft.id ? created : b)),
      }));
      setSyncStatus('synced');
    } catch {
      setSyncStatus('offline');
    }
  };

  const applyBoxSettingsUpdate = (
    boxId: string,
    updates: { name: string; mode: ChallengeMode; goal: number },
  ) => {
    updateBoxById(boxId, (box) => {
      const nextTicked = normalizeTickedDays(box.tickedDays, updates.mode);
      const nextDates = normalizeTickDates(box.tickDates, nextTicked);
      return {
        ...box,
        name: updates.name,
        mode: updates.mode,
        goal: updates.goal,
        tickedDays: nextTicked,
        tickDates: nextDates,
      };
    });
    setPickedDay(null);
    setJustSavedDay(null);
    setScreen('home');
  };

  const handleSaveBoxChanges = (
    boxId: string,
    updates: { name: string; mode: ChallengeMode; goal: number },
  ) => {
    const target = appState.boxes.find((b) => b.id === boxId);
    if (!target) return;
    const goalOrModeChanged =
      target.goal !== updates.goal || target.mode !== updates.mode;

    if (goalOrModeChanged && target.tickedDays.length > 0) {
      setPendingDialog({
        type: 'recalc_settings',
        boxId,
        ...updates,
      });
      return;
    }
    applyBoxSettingsUpdate(boxId, updates);
  };

  const handleArchiveBox = async (box: SavingsBox, goToAccount = true) => {
    const total = getTotalPeriods(box.mode);
    const isComplete = box.tickedDays.length >= total;
    updateBoxById(box.id, (prev) => ({
      ...prev,
      status: isComplete ? 'completed' : 'archived',
      completedAt: isComplete ? new Date().toISOString() : prev.completedAt,
    }));
    setPickedDay(null);
    setJustSavedDay(null);
    setMilestone(null);
    if (goToAccount) {
      setScreen('account');
    }
  };

  const handleReopenBox = (box: SavingsBox) => {
    updateBoxById(box.id, (prev) => ({
      ...prev,
      status: 'active',
    }));
    setAppState((prev) => ({ ...prev, activeBoxId: box.id }));
    setPickedDay(null);
    setJustSavedDay(null);
    setScreen('home');
  };

  const handleDeleteBox = (box: SavingsBox) => {
    setAppState((prev) => {
      const remaining = prev.boxes.filter((b) => b.id !== box.id);
      const remainingActive = remaining.filter((b) => b.status === 'active');
      return {
        ...prev,
        activeBoxId:
          prev.activeBoxId === box.id
            ? (remainingActive[0]?.id ?? '')
            : prev.activeBoxId,
        boxes: remaining,
      };
    });
    setPickedDay(null);
    setJustSavedDay(null);
    setSyncStatus('syncing');
    void deleteUserBox(box.id)
      .then(() => setSyncStatus('synced'))
      .catch(() => setSyncStatus('offline'));
    if (screen === 'goal_settings') {
      setScreen('home');
    }
  };

  const handleImportGuestBoxes = async () => {
    if (legacyGuestBoxes.length === 0) return;
    setSyncStatus('syncing');
    try {
      const merged = await importUserBoxes([
        ...appState.boxes,
        ...legacyGuestBoxes.map((b) => ({
          ...b,
          id: `guest-${b.id}`,
        })),
      ]);
      const nextActive = merged.filter((b) => b.status === 'active');
      setAppState({
        version: 2,
        activeBoxId: nextActive[0]?.id ?? merged[0]?.id ?? '',
        boxes: merged,
      });
      setLegacyGuestBoxes([]);
      setSyncStatus('synced');
    } catch {
      setSyncStatus('offline');
    }
  };

  const handleConfirmDialog = () => {
    if (!pendingDialog) return;

    if (pendingDialog.type === 'start_over' && activeBox) {
      updateBoxById(activeBox.id, (box) => ({
        ...box,
        tickedDays: [],
        tickDates: {},
      }));
      setPickedDay(null);
      setJustSavedDay(null);
      setMilestone(null);
      setScreen('home');
    } else if (pendingDialog.type === 'recalc_settings') {
      applyBoxSettingsUpdate(pendingDialog.boxId, {
        name: pendingDialog.name,
        mode: pendingDialog.mode,
        goal: pendingDialog.goal,
      });
    } else if (pendingDialog.type === 'delete_previous_box') {
      handleDeleteBox(pendingDialog.box);
    }

    setPendingDialog(null);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
  };

  if (sessionPending && !user) {
    return (
      <div
        className="phone-frame"
        style={{
          backgroundColor: '#2E0D42',
          color: '#FFFFFF',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 24,
          gap: 14,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 14,
          }}
          role="status"
        >
          <BoondLogo theme="dark" height={42} />
          <p
            className="display"
            style={{
              margin: 0,
              color: '#DCC6E8',
              fontSize: 20,
              fontWeight: 600,
              letterSpacing: '-0.01em',
            }}
          >
            Drop by drop, it fills
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onSignedIn={async () => {
          await refetchSession();
        }}
      />
    );
  }

  const initials = getUserInitials(user.name, user.email);

  return (
    <div className="phone-frame">
      {screen === 'goal_settings' && activeBox ? (
        <GoalSettingsView
          activeBoxes={activeBoxes}
          activeBox={activeBox}
          onBack={() => setScreen('home')}
          onSelectBox={(id) => {
            setAppState((prev) => ({ ...prev, activeBoxId: id }));
            setPickedDay(null);
            setJustSavedDay(null);
          }}
          onCreateBox={(name, goal, mode) => void handleCreateBox(name, goal, mode)}
          onSaveBoxChanges={handleSaveBoxChanges}
          onOpenBackup={() => setBackupOpen(true)}
          onArchiveBox={(box) => void handleArchiveBox(box, true)}
          onRequestStartOver={() => setPendingDialog({ type: 'start_over' })}
          onDeleteBoxConfirmed={handleDeleteBox}
        />
      ) : screen === 'account' ? (
        <AccountView
          userName={user.name ?? ''}
          userEmail={user.email ?? ''}
          initials={initials}
          syncStatus={syncStatus}
          previousBoxes={previousBoxes}
          theme={theme}
          onBack={() => setScreen('home')}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onInspectBox={(box) => {
            setInspectedPreviousBox(box);
            setGridFilter('all');
            setGridSheetOpen(true);
          }}
          onReopenBox={handleReopenBox}
          onRequestDeleteBox={(box) =>
            setPendingDialog({ type: 'delete_previous_box', box })
          }
          onSignOut={() => void handleSignOut()}
        />
      ) : (
        <>
          {legacyGuestBoxes.length > 0 ? (
            <div className="notice-bar" role="status">
              <span>
                Import {legacyGuestBoxes.length} local{' '}
                {legacyGuestBoxes.length === 1 ? 'box' : 'boxes'} into your account?
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn-keep"
                  onClick={() => setLegacyGuestBoxes([])}
                >
                  Skip
                </button>
                <button
                  type="button"
                  className="btn-delete-confirm"
                  style={{ backgroundColor: 'var(--accent)' }}
                  onClick={() => void handleImportGuestBoxes()}
                >
                  Import
                </button>
              </div>
            </div>
          ) : null}

          {milestone && activeBox ? (
            <div className="milestone-banner" role="status" aria-live="polite">
              <div>
                <strong>{milestone}% milestone reached!</strong>
                <span>
                  {activeBox.name} hit {milestone}% completion.
                </span>
              </div>
              <button
                type="button"
                className="btn-keep"
                onClick={() => setMilestone(null)}
              >
                Nice!
              </button>
            </div>
          ) : null}

          {boxesLoading && appState.boxes.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center' }} role="status">
              <h2 className="subpage-title">Loading your goals…</h2>
            </div>
          ) : activeBox && summary && insights ? (
            <HomeSavingsBox
              box={activeBox}
              tiles={tiles}
              summary={summary}
              insights={insights}
              initials={initials}
              pickedDay={pickedDay}
              hoppingDay={hoppingDay}
              justSavedDay={justSavedDay}
              isPickingAnimation={isPickingAnimation}
              onOpenGoalSettings={() => setScreen('goal_settings')}
              onOpenAccount={() => setScreen('account')}
              onOpenGridSheet={() => {
                setInspectedPreviousBox(null);
                setGridSheetOpen(true);
              }}
              onPickToday={handlePickToday}
              onMarkPickedSaved={handleMarkPickedSaved}
              onUndoLastSaved={handleUndoLastSaved}
              onSaveToPrevious={() => void handleArchiveBox(activeBox, true)}
              onRequestStartOver={() => setPendingDialog({ type: 'start_over' })}
            />
          ) : (
            <div className="subpage">
              <header className="home-header" style={{ padding: 0 }}>
                <h1 className="subpage-title">No active goal</h1>
                <button
                  type="button"
                  className="avatar-btn"
                  onClick={() => setScreen('account')}
                  aria-label="Open account and previous goals"
                >
                  {initials}
                </button>
              </header>
              <p className="helper-hint">
                Start a fresh savings goal or reopen one from Previous goals in your
                Account screen.
              </p>
              <button
                type="button"
                className="btn-cta-pink"
                onClick={() =>
                  void handleCreateBox('Main Savings Box', 200000, '100_days')
                }
              >
                Start new 100-day box
              </button>
              <button
                type="button"
                className="btn-outline-ink"
                onClick={() => setScreen('account')}
              >
                View previous goals ({previousBoxes.length})
              </button>
            </div>
          )}
        </>
      )}

      {sheetBox && sheetSummary ? (
        <SavingsGridSheet
          open={gridSheetOpen}
          boxName={sheetBox.name}
          tiles={sheetTiles}
          filter={gridFilter}
          summary={sheetSummary}
          pickedDay={inspectedPreviousBox ? null : pickedDay}
          readOnly={Boolean(inspectedPreviousBox)}
          tileRefs={sheetTileRefs}
          onChangeFilter={setGridFilter}
          onToggleTile={handleToggleTile}
          onPickToday={handlePickToday}
          onClose={() => {
            setGridSheetOpen(false);
            setInspectedPreviousBox(null);
          }}
        />
      ) : null}

      {activeBox ? (
        <BackupModal
          open={backupOpen}
          appState={appState}
          activeBox={activeBox}
          onImportState={(restored) => {
            setAppState(restored);
            setPickedDay(null);
            setJustSavedDay(null);
            setMilestone(null);
            setSyncStatus('syncing');
            void importUserBoxes(restored.boxes)
              .then((savedBoxes) => {
                const nextActive = savedBoxes.filter((b) => b.status === 'active');
                setAppState({
                  version: 2,
                  activeBoxId: nextActive[0]?.id ?? savedBoxes[0]?.id ?? '',
                  boxes: savedBoxes,
                });
                setSyncStatus('synced');
              })
              .catch(() => setSyncStatus('offline'));
          }}
          onClose={() => setBackupOpen(false)}
        />
      ) : null}

      <ConfirmDialog
        open={pendingDialog?.type === 'start_over' && Boolean(activeBox)}
        title="Start over?"
        message={
          activeBox
            ? `This clears all ${activeBox.tickedDays.length} ticked ${getPeriodLabel(
                activeBox.mode,
                true,
              )} in "${activeBox.name}" and resets your saved total to ₹0.`
            : ''
        }
        confirmLabel="Clear all ticks"
        confirmTone="danger"
        onConfirm={handleConfirmDialog}
        onCancel={() => setPendingDialog(null)}
      />

      <ConfirmDialog
        open={pendingDialog?.type === 'recalc_settings' && Boolean(activeBox)}
        title="Save & recalculate?"
        message={
          pendingDialog?.type === 'recalc_settings' && activeBox
            ? `You already have ${activeBox.tickedDays.length} saved ${getPeriodLabel(
                activeBox.mode,
                true,
              )}. Updating to ${
                pendingDialog.mode === '52_weeks' ? '52 weeks' : '100 days'
              } (${formatINR(pendingDialog.goal)}) will recalculate tile amounts${
                pendingDialog.mode === '52_weeks' &&
                activeBox.tickedDays.some((d) => d > 52)
                  ? ' and remove ticks above week 52'
                  : ''
              }.`
            : ''
        }
        confirmLabel="Save changes"
        confirmTone="primary"
        onConfirm={handleConfirmDialog}
        onCancel={() => setPendingDialog(null)}
      />

      <ConfirmDialog
        open={pendingDialog?.type === 'delete_previous_box'}
        title="Delete previous goal?"
        message={
          pendingDialog?.type === 'delete_previous_box'
            ? `Permanently delete "${pendingDialog.box.name}" (${
                pendingDialog.box.tickedDays.length
              }/${getTotalPeriods(pendingDialog.box.mode)} ${getPeriodLabel(
                pendingDialog.box.mode,
                true,
              )})?`
            : ''
        }
        confirmLabel="Delete"
        confirmTone="danger"
        onConfirm={handleConfirmDialog}
        onCancel={() => setPendingDialog(null)}
      />
    </div>
  );
}
