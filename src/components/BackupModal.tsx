import React, { useEffect, useRef, useState } from 'react';
import { buildBoxCsv, getLocalIsoDate } from '../utils/savingsMath';
import {
  PersistedAppState,
  SavingsBox,
  exportBackupJson,
  parseBackupJson,
} from '../utils/storage';

interface Props {
  open: boolean;
  appState: PersistedAppState;
  activeBox: SavingsBox;
  onImportState: (nextState: PersistedAppState) => void;
  onClose: () => void;
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const BackupModal: React.FC<Props> = ({
  open,
  appState,
  activeBox,
  onImportState,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<PersistedAppState | null>(null);

  useEffect(() => {
    if (!open) return;
    setStatusMessage(null);
    setErrorMessage(null);
    setPendingRestore(null);
    closeBtnRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const dateStamp = getLocalIsoDate();

  const handleExportJson = () => {
    const json = exportBackupJson(appState);
    downloadFile(
      `100-day-savings-backup-${dateStamp}.json`,
      json,
      'application/json',
    );
    setErrorMessage(null);
    setStatusMessage('JSON backup downloaded (includes all savings boxes).');
  };

  const handleExportCsv = () => {
    const csv = buildBoxCsv(
      activeBox.name,
      activeBox.goal,
      activeBox.tickedDays,
      activeBox.tickDates,
      activeBox.mode,
    );
    const slug =
      activeBox.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'savings-box';
    downloadFile(`${slug}-${dateStamp}.csv`, csv, 'text/csv;charset=utf-8');
    setErrorMessage(null);
    setStatusMessage(`CSV exported for "${activeBox.name}".`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      if (!parsed.ok || !parsed.state) {
        setStatusMessage(null);
        setErrorMessage(parsed.error ?? 'Invalid backup file.');
        return;
      }
      setErrorMessage(null);
      setPendingRestore(parsed.state);
    } catch {
      setStatusMessage(null);
      setErrorMessage('Could not read the selected file.');
    }
  };

  const confirmRestore = () => {
    if (!pendingRestore) return;
    onImportState(pendingRestore);
    setPendingRestore(null);
    setStatusMessage('Backup restored successfully.');
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-modal-title"
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <h2 id="backup-modal-title" className="modal-title">
            Back up goal
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="done-pill-btn"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        <p className="modal-body">
          Export a JSON backup of all your goals or download a CSV ledger for{' '}
          {activeBox.name}.
        </p>

        <div className="backup-actions">
          <button
            type="button"
            className="btn-cta-pink"
            onClick={handleExportJson}
          >
            Export JSON backup ({appState.boxes.length}{' '}
            {appState.boxes.length === 1 ? 'box' : 'boxes'})
          </button>
          <button
            type="button"
            className="btn-outline-ink"
            onClick={handleExportCsv}
          >
            Export CSV ({activeBox.name})
          </button>
          <button
            type="button"
            className="btn-gold-dark"
            onClick={() => fileInputRef.current?.click()}
          >
            Import JSON backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => void handleFileChange(e)}
            aria-label="Choose JSON backup file"
          />
        </div>

        {pendingRestore ? (
          <div className="inline-delete-bar" role="region" aria-label="Confirm restore">
            <span className="inline-delete-label">
              Replace with {pendingRestore.boxes.length}{' '}
              {pendingRestore.boxes.length === 1 ? 'box' : 'boxes'}?
            </span>
            <div className="inline-delete-actions">
              <button
                type="button"
                className="btn-keep"
                onClick={() => setPendingRestore(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-delete-confirm"
                onClick={confirmRestore}
              >
                Restore
              </button>
            </div>
          </div>
        ) : null}

        {errorMessage ? (
          <p className="error-text" role="alert">
            {errorMessage}
          </p>
        ) : null}

        {statusMessage ? (
          <p className="helper-hint" role="status" style={{ fontWeight: 700 }}>
            {statusMessage}
          </p>
        ) : null}
      </div>
    </div>
  );
};
