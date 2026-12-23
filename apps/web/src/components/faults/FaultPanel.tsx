import { useState } from 'react';
import { api } from '../../lib/api';
import type { FaultReport } from '../../lib/obd/diagnostics';
import { useAction } from '../../lib/useAction';
import { ConfirmDialog } from '../ConfirmDialog';
import { Section } from '../Section';
import { FaultCodeList } from './FaultCodeList';
import { FaultDetails } from './FaultDetails';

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
  const { busy, error, run } = useAction();
  const [confirmClear, setConfirmClear] = useState(false);
  const [savedTo, setSavedTo] = useState<string>();

  const save = async (action: 'read' | 'clear', report: FaultReport) => {
    if (!vehicleId) return;
    await api.saveFaultScan(vehicleId, { ...report, action, source });
    setSavedTo(vehicleLabel);
  };

  const count = faults ? new Set([...faults.stored, ...faults.pending]).size : 0;

  return (
    <Section
      title="Fehlerspeicher"
      error={error}
      actions={
        <>
          <button type="button" className="btn btn--small" disabled={busy} onClick={() => void run(async () => save('read', await read()))}>
            Fehler auslesen
          </button>
          {faults && count > 0 && (
            <button type="button" className="btn btn--small btn--danger" disabled={busy} onClick={() => setConfirmClear(true)}>
              Fehler löschen
            </button>
          )}
        </>
      }
    >
      <ConfirmDialog
        title="Fehlerspeicher löschen?"
        text="Das setzt auch die Bereitschaftstests zurück. Die Motorkontrollleuchte geht aus, die Ursache ist damit nicht behoben. Motor aus, Zündung an."
        confirmLabel="Endgültig löschen"
        isOpen={confirmClear}
        onOpenChange={setConfirmClear}
        onConfirm={() => void run(async () => save('clear', await clear()))}
      />
      {!faults && <p className="muted">Liest Fehler, Bereitschaftstests und Abgastests des Motorsteuergeräts (Standard-OBD).</p>}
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
          <FaultDetails report={faults} />
        </>
      )}
    </Section>
  );
}
