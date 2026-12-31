import React, { useEffect, useRef, useState } from 'react';
import {
  GridFilter,
  SavingsSummary,
  TileItem,
  filterTiles,
  formatINR,
  formatShortDate,
  getPeriodLabel,
  getTileAmount,
} from '../utils/savingsMath';

interface Props {
  open: boolean;
  boxName: string;
  tiles: TileItem[];
  filter: GridFilter;
  summary: SavingsSummary;
  pickedDay: number | null;
  readOnly?: boolean;
  tileRefs: React.MutableRefObject<Record<number, HTMLButtonElement | null>>;
  onChangeFilter: (next: GridFilter) => void;
  onToggleTile: (day: number) => void;
  onPickToday: () => void;
  onClose: () => void;
}

export const SavingsGridSheet: React.FC<Props> = ({
  open,
  boxName,
  tiles,
  filter,
  summary,
  pickedDay,
  readOnly = false,
  tileRefs,
  onChangeFilter,
  onToggleTile,
  onPickToday,
  onClose,
}) => {
  const doneBtnRef = useRef<HTMLButtonElement>(null);
  const [lastInteractedDay, setLastInteractedDay] = useState<number | null>(null);

  useEffect(() => {
    if (!open) {
      setLastInteractedDay(null);
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (pickedDay === null) {
      doneBtnRef.current?.focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, pickedDay]);

  if (!open) return null;

  const periodLabel = getPeriodLabel(summary.mode);
  const periodPlural = getPeriodLabel(summary.mode, true);
  const visibleTiles = filterTiles(tiles, filter);
  const toGoCount = summary.totalDays - summary.daysDone;

  const activeBarDay = pickedDay ?? lastInteractedDay;
  const activeBarTile =
    activeBarDay !== null ? tiles.find((t) => t.day === activeBarDay) ?? null : null;
  const activeBarAmount =
    activeBarDay !== null
      ? getTileAmount(summary.goal, activeBarDay, summary.mode)
      : null;

  const handleTileClick = (day: number) => {
    if (readOnly) return;
    setLastInteractedDay(day);
    onToggleTile(day);
  };

  return (
    <div
      className="grid-sheet-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="grid-sheet-slot-bar" aria-hidden="true">
        <span className="coin-slot" />
      </div>

      <section
        className="grid-sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="grid-sheet-title"
      >
        <header className="grid-sheet-header">
          <div>
            <h2 id="grid-sheet-title" className="grid-sheet-title">
              {boxName}
            </h2>
            <p className="grid-sheet-sub tabular">
              {formatINR(summary.totalSaved)} saved, {summary.daysDone} of{' '}
              {summary.totalDays} {periodPlural}
              {readOnly ? ' · Read-only' : ''}
            </p>
          </div>
          <button
            ref={doneBtnRef}
            type="button"
            className="done-pill-btn"
            onClick={onClose}
          >
            Done
          </button>
        </header>

        <div className="filter-track" role="tablist" aria-label="Filter savings tiles">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            className={`filter-pill tabular${filter === 'all' ? ' is-active' : ''}`}
            onClick={() => onChangeFilter('all')}
          >
            All {summary.totalDays}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'remaining'}
            className={`filter-pill tabular${filter === 'remaining' ? ' is-active' : ''}`}
            onClick={() => onChangeFilter('remaining')}
          >
            To go {toGoCount}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'saved'}
            className={`filter-pill tabular${filter === 'saved' ? ' is-active' : ''}`}
            onClick={() => onChangeFilter('saved')}
          >
            Saved {summary.daysDone}
          </button>
        </div>

        <div className="grid-sheet-scroll">
          {visibleTiles.length === 0 ? (
            <div className="empty-grid-msg" role="status">
              <h3>No tiles here yet</h3>
              <p>
                {filter === 'saved'
                  ? 'Tap any tile in All to mark it saved.'
                  : 'Every tile is saved!'}
              </p>
            </div>
          ) : (
            <div className="tiles-5col">
              {visibleTiles.map((tile) => {
                const isPicked = pickedDay === tile.day;
                const formattedAmount = formatINR(tile.amount);
                const dateNote = tile.tickedDate
                  ? ` on ${formatShortDate(tile.tickedDate)}`
                  : '';
                return (
                  <button
                    key={tile.day}
                    ref={(el) => {
                      tileRefs.current[tile.day] = el;
                    }}
                    type="button"
                    className={`full-tile${
                      isPicked
                        ? ' is-picked'
                        : tile.ticked
                          ? ' is-saved'
                          : ''
                    }`}
                    aria-pressed={tile.ticked}
                    aria-label={`${periodLabel} ${tile.day}, ${formattedAmount}, ${
                      tile.ticked ? `saved${dateNote}` : 'not saved'
                    }`}
                    disabled={readOnly}
                    onClick={() => handleTileClick(tile.day)}
                  >
                    <span className="full-tile-num tabular">
                      {summary.mode === '52_weeks' ? `W${tile.day}` : tile.day}
                    </span>
                    <span className="full-tile-amt tabular">{formattedAmount}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {!readOnly ? (
          <div className="grid-sheet-gold-bar">
            {activeBarTile && activeBarAmount !== null ? (
              <>
                <div>
                  <h3 className="grid-sheet-gold-title tabular">
                    {activeBarTile.ticked
                      ? `${formatINR(activeBarAmount)} saved`
                      : formatINR(activeBarAmount)}
                  </h3>
                  <p className="grid-sheet-gold-sub">
                    {activeBarTile.ticked
                      ? `${
                          summary.mode === '52_weeks'
                            ? `Week ${activeBarTile.day}`
                            : `Tile ${activeBarTile.day}`
                        } is filled`
                      : summary.mode === '52_weeks'
                        ? `Week ${activeBarTile.day} is this week’s pick`
                        : `Tile ${activeBarTile.day} is today’s pick`}
                  </p>
                </div>
                <button
                  type="button"
                  className="grid-sheet-gold-btn"
                  onClick={() => {
                    setLastInteractedDay(activeBarTile.day);
                    onToggleTile(activeBarTile.day);
                  }}
                >
                  {activeBarTile.ticked ? 'Undo' : 'Mark as saved'}
                </button>
              </>
            ) : (
              <>
                <div>
                  <h3 className="grid-sheet-gold-title">
                    {periodLabel} {Math.min(summary.totalDays, summary.daysDone + 1)}
                  </h3>
                  <p className="grid-sheet-gold-sub">
                    Tap any tile above or pick one at random
                  </p>
                </div>
                <button
                  type="button"
                  className="grid-sheet-gold-btn"
                  onClick={onPickToday}
                  disabled={summary.isComplete}
                >
                  Pick today&apos;s amount
                </button>
              </>
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
};
