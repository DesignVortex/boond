import React from 'react';
import {
  buildTiles,
  calculateSummary,
  formatINR,
  getPeriodLabel,
} from '../utils/savingsMath';
import { SavingsBox, ThemeMode } from '../utils/storage';

interface Props {
  userName: string;
  userEmail: string;
  initials: string;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'offline';
  previousBoxes: SavingsBox[];
  theme: ThemeMode;
  onBack: () => void;
  onToggleTheme: () => void;
  onInspectBox: (box: SavingsBox) => void;
  onReopenBox: (box: SavingsBox) => void;
  onRequestDeleteBox: (box: SavingsBox) => void;
  onSignOut: () => void;
}

export const AccountView: React.FC<Props> = ({
  userName,
  userEmail,
  initials,
  syncStatus,
  previousBoxes,
  theme,
  onBack,
  onToggleTheme,
  onInspectBox,
  onReopenBox,
  onRequestDeleteBox,
  onSignOut,
}) => {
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
        <h1 className="subpage-title">Account</h1>
      </header>

      <div className="profile-card-row">
        <div className="avatar-lg" aria-hidden="true">
          {initials}
        </div>
        <div>
          <h2 className="profile-name">{userName || userEmail}</h2>
          <p className={`sync-status-line${syncStatus === 'offline' ? ' is-offline' : ''}`}>
            <span aria-hidden="true">
              {syncStatus === 'offline' ? '•' : syncStatus === 'syncing' ? '↻' : '✓'}
            </span>
            <span>
              {syncStatus === 'offline'
                ? 'Offline (cached locally)'
                : syncStatus === 'syncing'
                  ? 'Syncing…'
                  : 'Synced'}
            </span>
          </p>
        </div>
      </div>

      <section aria-label="Previous goals" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 className="section-heading">Previous goals</h2>

        {previousBoxes.length === 0 ? (
          <div className="prev-empty-box">
            <span className="coin-slot" aria-hidden="true" />
            <div className="mini-grid" aria-hidden="true">
              {Array.from({ length: 50 }, (_, i) => (
                <span key={i + 1} className="mini-tile tabular">
                  {i + 1}
                </span>
              ))}
            </div>
            <div className="prev-empty-copy">
              <h3>No previous goals yet</h3>
              <p>
                Finish a goal, or move one here from goal settings, and its box stays for
                you to look back on.
              </p>
            </div>
          </div>
        ) : (
          <div className="prev-box-list">
            {previousBoxes.map((box) => {
              const summary = calculateSummary(box.goal, box.tickedDays, box.mode);
              const tiles = buildTiles(box.goal, box.tickedDays, box.tickDates, box.mode);
              const periodPlural = getPeriodLabel(box.mode, true);
              return (
                <article key={box.id} className="prev-box-card">
                  <span className="coin-slot" aria-hidden="true" />

                  <div className="box-summary-row">
                    <div>
                      <span className="box-sub-label">
                        {box.name} ·{' '}
                        {box.status === 'completed' || summary.isComplete
                          ? 'Completed'
                          : 'Archived'}
                      </span>
                      <span className="box-hero-amount tabular">
                        {formatINR(summary.totalSaved)}
                      </span>
                    </div>
                    <div className="box-right-col tabular">
                      <div>
                        {summary.daysDone}/{summary.totalDays} {periodPlural}
                      </div>
                      <div>of {formatINR(summary.goal)}</div>
                    </div>
                  </div>

                  <div className="mini-grid" aria-hidden="true">
                    {tiles.map((tile) => (
                      <span
                        key={tile.day}
                        className={`mini-tile tabular${tile.ticked ? ' is-saved' : ''}`}
                      >
                        {tile.day}
                      </span>
                    ))}
                  </div>

                  <div className="prev-box-actions">
                    <button
                      type="button"
                      className="prev-box-btn"
                      onClick={() => onInspectBox(box)}
                    >
                      View grid
                    </button>
                    <button
                      type="button"
                      className="prev-box-btn is-gold"
                      onClick={() => onReopenBox(box)}
                    >
                      Move to current
                    </button>
                    <button
                      type="button"
                      className="prev-box-btn is-danger"
                      onClick={() => onRequestDeleteBox(box)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="grouped-card settings-bottom">
        <button
          type="button"
          className="switch-row"
          role="switch"
          aria-checked={theme === 'dark'}
          onClick={onToggleTheme}
        >
          <span>Dark mode</span>
          <span
            className={`pill-switch${theme === 'dark' ? ' is-on' : ''}`}
            aria-hidden="true"
          >
            <span className="pill-switch-knob" />
          </span>
        </button>

        <button
          type="button"
          className="grouped-row-btn grouped-row-divider"
          onClick={onSignOut}
        >
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );
};
