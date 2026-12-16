import { useState } from 'react';
import { api } from '../../lib/api';
import type { FaultReport } from '../../lib/obd/dtc';
import { ErrorNotice } from '../ErrorNotice';
import { FaultCodeList } from './FaultCodeList';

interface FaultPanelProps {
  faults: FaultReport | null;
  /** Vehicle the read-out is saved to; empty when there is none. */
  vehicleId: string;
  vehicleLabel: string;
  source: string;
  read: () => Promise<FaultReport>;
  clear: () => Promise<FaultReport>;
}

/** Live page: read and clear the engine fault memory and save each step to the vehicle. */
export function FaultPanel({ faults, vehicleId, vehicleLabel, source, read, clear }: FaultPanelProps) {
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [error, setError] = useState<Error>();
  const [savedTo, setSavedTo] = useState<string>();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setBusy(false);
    }
  }

  const save = async (action: 'read' | 'clear', report: FaultReport) => {
    if (!vehicleId) return;
    await api.saveFaultScan(vehicleId, {
      action,
      milOn: report.milOn,
      stored: report.stored,
      pending: report.pending,
      source,
    });
    setSavedTo(vehicleLabel);
  };

  const count = faults ? new Set([...faults.stored, ...faults.pending]).size : 0;

  return (
    <section className="card section" aria-labelledby="faults-heading">
      <div className="section__header">
        <h2 id="faults-heading">Fehlerspeicher</h2>
        <div className="actions">
          <button
            type="button"
            className="btn btn--small"
            disabled={busy}
            onClick={() =>
              run(async () => {
                setConfirmClear(false);
                await save('read', await read());
              })
            }
          >
            Fehler auslesen
          </button>
          {faults && count > 0 && !confirmClear && (
            <button type="button" className="btn btn--small btn--danger" disabled={busy} onClick={() => setConfirmClear(true)}>
              Fehler löschen
            </button>
          )}
        </div>
      </div>
      {error && <ErrorNotice error={error} />}
      {confirmClear && (
        <div className="notice notice--danger" role="alert">
          <span>
            Fehlerspeicher wirklich löschen? Das setzt auch die Bereitschaftstests zurück, die Motorkontrollleuchte geht aus und die Ursache
            ist damit nicht behoben. Motor aus, Zündung an.
          </span>
          <div className="actions">
            <button type="button" className="btn btn--small" onClick={() => setConfirmClear(false)}>
              Abbrechen
            </button>
            <button
              type="button"
              className="btn btn--small btn--danger"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  setConfirmClear(false);
                  await save('clear', await clear());
                })
              }
            >
              Endgültig löschen
            </button>
          </div>
        </div>
      )}
      {!faults && <p className="muted">Liest gespeicherte und sporadische Fehler des Motorsteuergeräts (Standard-OBD).</p>}
      {faults && (
        <>
          <p className="fault-summary">
            {faults.milOn === null
              ? 'Motorkontrollleuchte unbekannt'
              : faults.milOn
                ? 'Motorkontrollleuchte an'
                : 'Motorkontrollleuchte aus'}{' '}
            · {count === 0 ? 'keine Fehler' : `${count} Fehler`}
            {savedTo && ` · gespeichert bei ${savedTo}`}
          </p>
          <FaultCodeList stored={faults.stored} pending={faults.pending} />
        </>
      )}
    </section>
  );
}
