import React, { useEffect, useRef, useState } from 'react';
import {
  ChallengeMode,
  DEFAULT_GOAL,
  MAX_GOAL,
  formatINR,
  getMinGoalForMode,
  getTileAmount,
  getTotalPeriods,
  validateGoal,
} from '../utils/savingsMath';
import { MAX_BOX_NAME_LENGTH, SavingsBox } from '../utils/storage';

interface Props {
  activeBoxes: SavingsBox[];
  activeBox: SavingsBox;
  onBack: () => void;
  onSelectBox: (boxId: string) => void;
  onCreateBox: (name: string, goal: number, mode: ChallengeMode) => void;
  onSaveBoxChanges: (
    boxId: string,
    updates: { name: string; mode: ChallengeMode; goal: number },
  ) => void;
  onOpenBackup: () => void;
  onArchiveBox: (box: SavingsBox) => void;
  onRequestStartOver: () => void;
  onDeleteBoxConfirmed: (box: SavingsBox) => void;
}

export const GoalSettingsView: React.FC<Props> = ({
  activeBoxes,
  activeBox,
  onBack,
  onSelectBox,
  onCreateBox,
  onSaveBoxChanges,
  onOpenBackup,
  onArchiveBox,
  onRequestStartOver,
  onDeleteBoxConfirmed,
}) => {
  const [nameInput, setNameInput] = useState(activeBox.name);
  const [modeInput, setModeInput] = useState<ChallengeMode>(activeBox.mode);
  const [goalInput, setGoalInput] = useState(String(activeBox.goal));
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteInline, setConfirmDeleteInline] = useState(false);

  const [creatingNew, setCreatingNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMode, setNewMode] = useState<ChallengeMode>('100_days');
  const [newGoal, setNewGoal] = useState(String(DEFAULT_GOAL));
  const [newError, setNewError] = useState<string | null>(null);
  const newNameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNameInput(activeBox.name);
    setModeInput(activeBox.mode);
    setGoalInput(String(activeBox.goal));
    setError(null);
    setConfirmDeleteInline(false);
  }, [activeBox]);

  useEffect(() => {
    if (!creatingNew) return;
    newNameRef.current?.focus();
  }, [creatingNew]);

  const minGoal = getMinGoalForMode(modeInput);
  const parsedGoalCheck = validateGoal(goalInput, modeInput);
  const previewGoal = parsedGoalCheck.valid && parsedGoalCheck.value ? parsedGoalCheck.value : null;
  const totalPeriods = getTotalPeriods(modeInput);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      setError('Enter a name for this goal.');
      return;
    }
    const check = validateGoal(goalInput, modeInput);
    if (!check.valid || check.value === null) {
      setError(
        `Enter an amount from ${formatINR(minGoal)} to ${formatINR(MAX_GOAL)}.`,
      );
      return;
    }
    setError(null);
    onSaveBoxChanges(activeBox.id, {
      name: trimmedName.slice(0, MAX_BOX_NAME_LENGTH),
      mode: modeInput,
      goal: check.value,
    });
  };

  const handleCreateNew = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setNewError('Enter a name for your new goal.');
      return;
    }
    const check = validateGoal(newGoal, newMode);
    if (!check.valid || check.value === null) {
      setNewError(check.error ?? 'Invalid goal amount.');
      return;
    }
    onCreateBox(trimmed, check.value, newMode);
    setCreatingNew(false);
    setNewName('');
    setNewGoal(String(DEFAULT_GOAL));
    setNewError(null);
  };

  return (
    <div className="subpage">
      <header className="subpage-header">
        <button
          type="button"
          className="back-btn"
          onClick={onBack}
          aria-label="Back to savings box"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <h1 className="subpage-title">Goal settings</h1>
      </header>

      <div className="goal-switcher-row" role="tablist" aria-label="Current goals">
        {activeBoxes.map((box) => {
          const isActive = box.id === activeBox.id;
          return (
            <button
              key={box.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`goal-pill-tab${isActive ? ' is-active' : ''}`}
              onClick={() => onSelectBox(box.id)}
            >
              <span>{box.name}</span>
              <span className="goal-pill-count tabular">
                {box.tickedDays.length}/{getTotalPeriods(box.mode)}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          className="new-goal-outline-btn"
          onClick={() => {
            setNewName('');
            setNewMode('100_days');
            setNewGoal(String(DEFAULT_GOAL));
            setNewError(null);
            setCreatingNew(true);
          }}
        >
          New goal
        </button>
      </div>

      <form className="auth-form" onSubmit={handleSave} noValidate>
        <div className="field-group">
          <label className="field-label" htmlFor="settings-goal-name">
            Goal name
          </label>
          <div className="text-input-box">
            <input
              id="settings-goal-name"
              className="text-input"
              type="text"
              value={nameInput}
              maxLength={MAX_BOX_NAME_LENGTH}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (error) setError(null);
              }}
            />
          </div>
        </div>

        <div className="field-group">
          <span className="field-label">Challenge</span>
          <div className="challenge-grid" role="radiogroup" aria-label="Challenge duration">
            <button
              type="button"
              role="radio"
              aria-checked={modeInput === '100_days'}
              className={`challenge-card${modeInput === '100_days' ? ' is-selected' : ''}`}
              onClick={() => {
                setModeInput('100_days');
                setError(null);
              }}
            >
              <span className="challenge-card-title">100 days</span>
              <span className="challenge-card-sub">One tile a day</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={modeInput === '52_weeks'}
              className={`challenge-card${modeInput === '52_weeks' ? ' is-selected' : ''}`}
              onClick={() => {
                setModeInput('52_weeks');
                setError(null);
              }}
            >
              <span className="challenge-card-title">52 weeks</span>
              <span className="challenge-card-sub">One tile a week</span>
            </button>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="goal-input">
            Goal amount
          </label>
          <div className={`text-input-box${error ? ' has-error' : ''}`}>
            <span className="rupee-prefix" aria-hidden="true">
              ₹
            </span>
            <input
              id="goal-input"
              className="text-input goal-amount-input tabular"
              type="text"
              inputMode="numeric"
              maxLength={7}
              value={goalInput}
              onChange={(e) => {
                setGoalInput(e.target.value.replace(/[^\d]/g, ''));
                if (error) setError(null);
              }}
            />
          </div>
          {error ? (
            <p className="error-text" role="alert">
              {error}
            </p>
          ) : previewGoal !== null ? (
            <p className="helper-hint tabular">
              Tiles run from {formatINR(getTileAmount(previewGoal, 1, modeInput))} to{' '}
              {formatINR(getTileAmount(previewGoal, totalPeriods, modeInput))}. Limit{' '}
              {formatINR(MAX_GOAL)}.
            </p>
          ) : (
            <p className="error-text" role="alert">
              Enter an amount from {formatINR(minGoal)} to {formatINR(MAX_GOAL)}.
            </p>
          )}
        </div>

        <button type="submit" className="btn-cta-pink">
          Save changes
        </button>
      </form>

      <div className="grouped-card">
        <button type="button" className="grouped-row-btn" onClick={onOpenBackup}>
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>Back up goal</span>
        </button>

        <button
          type="button"
          className="grouped-row-btn"
          onClick={() => onArchiveBox(activeBox)}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="21 8 21 21 3 21 3 8" />
            <rect x="1" y="3" width="22" height="5" />
            <line x1="10" y1="12" x2="14" y2="12" />
          </svg>
          <span>Move to previous goals</span>
        </button>

        <button
          type="button"
          className="grouped-row-btn"
          onClick={onRequestStartOver}
          disabled={activeBox.tickedDays.length === 0}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="1 4 1 10 7 10" />
            <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
          </svg>
          <span>Start over</span>
        </button>

        {confirmDeleteInline ? (
          <div className="inline-delete-bar" role="region" aria-label="Confirm delete goal">
            <span className="inline-delete-label">Delete for good?</span>
            <div className="inline-delete-actions">
              <button
                type="button"
                className="btn-keep"
                onClick={() => setConfirmDeleteInline(false)}
              >
                Keep it
              </button>
              <button
                type="button"
                className="btn-delete-confirm"
                onClick={() => onDeleteBoxConfirmed(activeBox)}
              >
                Delete
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="grouped-row-btn is-danger"
            onClick={() => setConfirmDeleteInline(true)}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6" />
              <path d="M14 11v6" />
            </svg>
            <span>Delete goal</span>
          </button>
        )}
      </div>

      {creatingNew ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreatingNew(false);
          }}
        >
          <form
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-goal-modal-title"
            onSubmit={handleCreateNew}
          >
            <h2 id="new-goal-modal-title" className="modal-title">
              New savings goal
            </h2>

            <div className="field-group">
              <label className="field-label" htmlFor="new-goal-name">
                Goal name
              </label>
              <div className="text-input-box">
                <input
                  ref={newNameRef}
                  id="new-goal-name"
                  className="text-input"
                  type="text"
                  placeholder="e.g. Emergency Fund"
                  maxLength={MAX_BOX_NAME_LENGTH}
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (newError) setNewError(null);
                  }}
                />
              </div>
            </div>

            <div className="challenge-grid">
              <button
                type="button"
                className={`challenge-card${newMode === '100_days' ? ' is-selected' : ''}`}
                onClick={() => {
                  setNewMode('100_days');
                  setNewError(null);
                }}
              >
                <span className="challenge-card-title">100 days</span>
                <span className="challenge-card-sub">One tile a day</span>
              </button>
              <button
                type="button"
                className={`challenge-card${newMode === '52_weeks' ? ' is-selected' : ''}`}
                onClick={() => {
                  setNewMode('52_weeks');
                  setNewError(null);
                }}
              >
                <span className="challenge-card-title">52 weeks</span>
                <span className="challenge-card-sub">One tile a week</span>
              </button>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="new-goal-amount">
                Goal amount ({formatINR(getMinGoalForMode(newMode))}–{formatINR(MAX_GOAL)})
              </label>
              <div className="text-input-box">
                <span className="rupee-prefix" aria-hidden="true">
                  ₹
                </span>
                <input
                  id="new-goal-amount"
                  className="text-input goal-amount-input tabular"
                  type="text"
                  inputMode="numeric"
                  maxLength={7}
                  value={newGoal}
                  onChange={(e) => {
                    setNewGoal(e.target.value.replace(/[^\d]/g, ''));
                    if (newError) setNewError(null);
                  }}
                />
              </div>
            </div>

            {newError ? (
              <p className="error-text" role="alert">
                {newError}
              </p>
            ) : null}

            <div className="modal-actions">
              <button
                type="button"
                className="done-pill-btn"
                onClick={() => setCreatingNew(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn-cta-pink">
                Create goal
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
};
