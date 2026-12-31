import React from 'react';
import {
  SavingsInsights,
  SavingsSummary,
  TileItem,
  formatINR,
  getPeriodLabel,
  getTileAmount,
} from '../utils/savingsMath';
import { SavingsBox } from '../utils/storage';

interface Props {
  box: SavingsBox;
  tiles: TileItem[];
  summary: SavingsSummary;
  insights: SavingsInsights;
  initials: string;
  pickedDay: number | null;
  hoppingDay: number | null;
  justSavedDay: number | null;
  isPickingAnimation: boolean;
  onOpenGoalSettings: () => void;
  onOpenAccount: () => void;
  onOpenGridSheet: () => void;
  onPickToday: () => void;
  onMarkPickedSaved: () => void;
  onUndoLastSaved: () => void;
  onSaveToPrevious: () => void;
  onRequestStartOver: () => void;
}

export const HomeSavingsBox: React.FC<Props> = ({
  box,
  tiles,
  summary,
  insights,
  initials,
  pickedDay,
  hoppingDay,
  justSavedDay,
  isPickingAnimation,
  onOpenGoalSettings,
  onOpenAccount,
  onOpenGridSheet,
  onPickToday,
  onMarkPickedSaved,
  onUndoLastSaved,
  onSaveToPrevious,
  onRequestStartOver,
}) => {
  const periodLabel = getPeriodLabel(box.mode);
  const periodPlural = box.mode === '52_weeks' ? 'Weeks' : 'Days';
  const currentPeriodNumber = Math.min(summary.totalDays, summary.daysDone + 1);

  const pickedAmount =
    pickedDay !== null ? getTileAmount(box.goal, pickedDay, box.mode) : null;
  const justSavedAmount =
    justSavedDay !== null ? getTileAmount(box.goal, justSavedDay, box.mode) : null;

  const renderGoldActionSheet = () => {
    if (summary.isComplete) {
      return (
        <section className="gold-sheet" aria-label="Challenge complete">
          <div>
            <h2 className="gold-heading">All {summary.totalDays} saved!</h2>
            <p className="gold-subtitle tabular">
              You reached your {formatINR(summary.goal)} goal.
            </p>
          </div>
          <div className="gold-btn-row">
            <button
              type="button"
              className="btn-gold-dark"
              onClick={onSaveToPrevious}
            >
              Save to previous
            </button>
            <button
              type="button"
              className="btn-gold-outline"
              onClick={onRequestStartOver}
            >
              Start over
            </button>
          </div>
        </section>
      );
    }

    if (justSavedDay !== null && justSavedAmount !== null) {
      return (
        <section className="gold-sheet" aria-label="Saved confirmation">
          <div>
            <h2 className="gold-heading tabular">{formatINR(justSavedAmount)} saved</h2>
            <p className="gold-subtitle">
              {box.mode === '52_weeks' ? `Week ${justSavedDay}` : `Tile ${justSavedDay}`} is
              filled. Next pick is {box.mode === '52_weeks' ? 'next week' : 'tomorrow'}.
            </p>
          </div>
          <button
            type="button"
            className="btn-gold-outline full-width"
            onClick={onUndoLastSaved}
          >
            Undo
          </button>
        </section>
      );
    }

    if (pickedDay !== null && pickedAmount !== null) {
      return (
        <section className="gold-sheet" aria-label="Today's pick">
          <div>
            <h2 className="gold-heading tabular">{formatINR(pickedAmount)}</h2>
            <p className="gold-subtitle">
              {box.mode === '52_weeks' ? `Week ${pickedDay}` : `Tile ${pickedDay}`}. Set this
              aside {box.mode === '52_weeks' ? 'this week' : 'today'}.
            </p>
          </div>
          <div className="gold-btn-row">
            <button
              type="button"
              className="btn-gold-dark"
              onClick={onMarkPickedSaved}
            >
              Mark as saved
            </button>
            <button
              type="button"
              className="btn-gold-outline"
              onClick={onPickToday}
              disabled={isPickingAnimation}
            >
              Pick again
            </button>
          </div>
        </section>
      );
    }

    return (
      <section className="gold-sheet" aria-label="Pick today's savings amount">
        <div>
          <h2 className="gold-heading tabular">
            {periodLabel} {currentPeriodNumber}
          </h2>
          <p className="gold-subtitle">
            Pick a tile at random, then set that much aside.
          </p>
        </div>
        <button
          type="button"
          className="btn-gold-dark full-width"
          onClick={onPickToday}
          disabled={isPickingAnimation}
        >
          {isPickingAnimation ? 'Picking…' : "Pick today's amount"}
        </button>
      </section>
    );
  };

  return (
    <>
      <header className="home-header">
        <button
          type="button"
          className="box-title-trigger"
          onClick={onOpenGoalSettings}
          aria-label={`${box.name}, open goal settings`}
        >
          <span className="box-title-text">{box.name}</span>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        <button
          type="button"
          className="avatar-btn"
          onClick={onOpenAccount}
          aria-label="Open account and previous goals"
        >
          {initials}
        </button>
      </header>

      <button
        type="button"
        className="savings-box-card"
        onClick={onOpenGridSheet}
        aria-label={`Open ${box.name} savings grid. ${formatINR(summary.totalSaved)} saved of ${formatINR(summary.goal)}.`}
      >
        <span className="coin-slot" aria-hidden="true" />

        <div className="box-summary-row">
          <div>
            <span className="box-sub-label">Saved so far</span>
            <span className="box-hero-amount tabular" data-testid="total-saved">
              {formatINR(summary.totalSaved)}
            </span>
          </div>
          <div className="box-right-col tabular">
            <div>{formatINR(summary.amountRemaining)} to go</div>
            <div>of {formatINR(summary.goal)}</div>
          </div>
        </div>

        <div className="mini-grid" aria-hidden="true">
          {tiles.map((tile) => {
            const isPicked = pickedDay === tile.day;
            const isHopping = hoppingDay === tile.day;
            return (
              <span
                key={tile.day}
                className={`mini-tile tabular${
                  isHopping
                    ? ' is-hopping'
                    : isPicked
                      ? ' is-picked'
                      : tile.ticked
                        ? ' is-saved'
                        : ''
                }`}
              >
                {tile.day}
              </span>
            );
          })}
        </div>
      </button>

      <dl className="stats-strip" aria-label="Savings statistics">
        <div>
          <dt>{periodPlural} done</dt>
          <dd className="tabular" data-testid="days-done">
            {summary.daysDone} / {summary.totalDays}
          </dd>
        </div>
        <div>
          <dt>Streak</dt>
          <dd className="tabular">
            {insights.currentStreak} {insights.currentStreak === 1 ? 'day' : 'days'}
          </dd>
        </div>
        <div>
          <dt>This week</dt>
          <dd className="tabular">{formatINR(insights.savedThisWeek)}</dd>
        </div>
        <div>
          <dt>Est. finish</dt>
          <dd className="tabular">{insights.projectedFinishDate ?? '—'}</dd>
        </div>
      </dl>

      {renderGoldActionSheet()}
    </>
  );
};
