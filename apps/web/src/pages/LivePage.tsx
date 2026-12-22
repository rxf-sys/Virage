import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ErrorNotice } from '../components/ErrorNotice';
import { FaultPanel } from '../components/faults/FaultPanel';
import { Gauge } from '../components/logs/Gauge';
import { LogChart } from '../components/logs/LogChart';
import { PageHeader } from '../components/PageHeader';
import { api } from '../lib/api';
import { queries } from '../lib/queries';
import { formatSeconds } from '../lib/chart';
import { formatDate, vehicleTitle } from '../lib/format';
import { LOG_COLORS } from '../lib/logs';
import { isBluetoothAvailable } from '../lib/obd/bluetooth';
import { PID_BY_CODE, PIDS } from '../lib/obd/pids';
import { MAX_LIVE_PIDS, useLiveObd, WINDOW_S } from '../lib/obd/useLiveObd';

export function LivePage() {
  const live = useLiveObd();
  const navigate = useNavigate();
  const vehicles = useQuery(queries.vehicles());
  const [vehicleId, setVehicleId] = useState('');
  const versions = useQuery({ ...queries.vehicleVersions(vehicleId ?? ''), enabled: Boolean(vehicleId) });
  const [versionId, setVersionId] = useState('');
  const [hoverT, setHoverT] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<Error>();
  const bluetooth = isBluetoothAvailable();
  const targetVehicle = vehicleId || vehicles.data?.[0]?.id || '';

  const latestT = Math.max(0, ...Object.values(live.latest).map((s) => s.t));
  const windowStart = Math.max(0, latestT - WINDOW_S);

  async function stopAndSave() {
    const result = live.stopRecording();
    if (!result || !targetVehicle) return;
    const pids = Object.keys(result.data).filter((pid) => (result.data[pid]?.[0].length ?? 0) > 0);
    if (pids.length === 0) {
      setSaveError(new Error('Die Aufnahme enthält keine Messwerte.'));
      return;
    }
    setSaving(true);
    setSaveError(undefined);
    try {
      const log = await api.saveRecording(targetVehicle, {
        title: `Live ${formatDate(result.startedAt)} ${result.startedAt.slice(11, 16)}`,
        versionId: versionId || null,
        recordedAt: result.startedAt,
        source: `Virage Live · ${live.adapter?.version || live.adapter?.name || 'OBD'}`,
        channels: pids.map((pid) => ({ name: PID_BY_CODE.get(pid)!.name, unit: PID_BY_CODE.get(pid)!.unit })),
        series: pids.map((pid) => result.data[pid]!),
      });
      navigate(`/logs/${log.id}`);
    } catch (error) {
      setSaveError(error instanceof Error ? error : new Error(String(error)));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="OBD"
        title="Live-Daten"
        description={
          live.adapter
            ? `${live.adapter.name}${live.adapter.version ? ` · ${live.adapter.version}` : ''} · ${live.rate.toFixed(1).replace('.', ',')} Runden/s`
            : 'Motordaten live über einen Bluetooth-OBD-Adapter (ELM327-kompatibel).'
        }
        actions={
          live.status === 'connected' ? (
            <button type="button" className="btn" onClick={() => void live.disconnect()}>
              Trennen
            </button>
          ) : undefined
        }
      />
      {live.error && <ErrorNotice error={live.error} />}
      {saveError && <ErrorNotice error={saveError} />}

      {live.status !== 'connected' && (
        <section className="card section live-connect" aria-label="Verbinden">
          <div className="live-connect__options">
            <div className="live-connect__option">
              <h2>Bluetooth-Adapter</h2>
              <p className="muted">
                Stecke den Adapter in die OBD-Buchse, schalte die Zündung ein und wähle ihn im Dialog des Browsers aus.
              </p>
              <button
                type="button"
                className="btn btn--primary"
                disabled={!bluetooth || live.status === 'connecting'}
                onClick={() => void live.connect('bluetooth')}
              >
                {live.status === 'connecting' ? 'Verbinde …' : 'Adapter verbinden'}
              </button>
              {!bluetooth && (
                <p className="field__hint">Web Bluetooth gibt es nur in Chrome und Edge am Rechner oder unter Android, nicht auf dem iPhone.</p>
              )}
            </div>
            <div className="live-connect__option">
              <h2>Simulator</h2>
              <p className="muted">Ein simulierter 2.0 TSI zum Ausprobieren: Leerlauf, Beschleunigung durch die Gänge, Rollen.</p>
              <button type="button" className="btn" disabled={live.status === 'connecting'} onClick={() => void live.connect('simulator')}>
                Simulator starten
              </button>
            </div>
          </div>
          <p className="muted live-connect__note">
            Getestet ist das Protokoll mit ELM327-kompatiblen BLE-Adaptern. Adapter, die nur mit ihrer Hersteller-App sprechen (z. B. Carly),
            können hier nicht verbunden werden. Für VCDS-Messwerte nutze den <Link to="/">Import bei der Messfahrt</Link> am Fahrzeug.
          </p>
        </section>
      )}

      {live.status === 'connected' && (
        <>
          <section className="card log-controls" aria-label="Messwerte">
            <div className="chip-row" role="group" aria-label="Messwerte">
              {PIDS.filter((p) => live.supported.includes(p.pid)).map((p) => (
                <button
                  key={p.pid}
                  type="button"
                  className="chip"
                  aria-pressed={live.selected.includes(p.pid)}
                  disabled={!live.selected.includes(p.pid) && live.selected.length >= MAX_LIVE_PIDS}
                  onClick={() => live.toggle(p.pid)}
                >
                  {p.name}
                </button>
              ))}
            </div>
            <span className="muted live-hint">Je mehr Werte, desto seltener wird jeder einzelne abgefragt.</span>
          </section>

          <div className="gauge-grid">
            {live.selected.map((pid) => {
              const def = PID_BY_CODE.get(pid)!;
              return <Gauge key={pid} label={def.name} unit={def.unit} value={live.latest[pid]?.v} min={def.min} max={def.max} />;
            })}
          </div>

          <section className="card section live-record" aria-label="Aufnahme">
            <AnimatePresence mode="wait" initial={false}>
              {live.recording ? (
                <motion.div key="rec" className="live-record__row" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <span className="live-record__dot" aria-hidden="true" />
                  <span>
                    Aufnahme läuft · {formatSeconds(Math.max(0, latestT - live.recording.startT))} · {live.recording.samples} Werte
                  </span>
                  <button type="button" className="btn btn--primary" disabled={saving || !targetVehicle} onClick={() => void stopAndSave()}>
                    Stoppen und speichern
                  </button>
                  <button type="button" className="btn" disabled={saving} onClick={() => live.stopRecording()}>
                    Verwerfen
                  </button>
                </motion.div>
              ) : (
                <motion.div key="idle" className="live-record__row" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <label className="select">
                    <span className="visually-hidden">Fahrzeug</span>
                    <select value={targetVehicle} onChange={(e) => setVehicleId(e.target.value)}>
                      {vehicles.data?.map((v) => (
                        <option key={v.id} value={v.id}>
                          {vehicleTitle(v)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {(versions.data?.length ?? 0) > 0 && (
                    <label className="select">
                      <span className="visually-hidden">Version</span>
                      <select value={versionId} onChange={(e) => setVersionId(e.target.value)}>
                        <option value="">Ohne Version</option>
                        {versions.data?.map((v) => (
                          <option key={v.id} value={v.id}>
                            V{v.number} · {v.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button type="button" className="btn btn--primary" disabled={!targetVehicle} onClick={live.startRecording}>
                    Aufnahme starten
                  </button>
                  {vehicles.data?.length === 0 && (
                    <span className="muted">
                      Zum Speichern zuerst ein <Link to="/vehicles/new">Fahrzeug anlegen</Link>.
                    </span>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          <FaultPanel
            faults={live.faults}
            vehicleId={targetVehicle}
            vehicleLabel={vehicles.data?.find((v) => v.id === targetVehicle)?.model ?? ''}
            source={`Virage Live · ${live.adapter?.version || live.adapter?.name || 'OBD'}`}
            read={live.readFaultMemory}
            clear={live.clearFaultMemory}
          />

          <section className="card section log-charts" aria-label="Verlauf der letzten 60 Sekunden" onPointerLeave={() => setHoverT(null)}>
            {live.selected.map((pid) => {
              const def = PID_BY_CODE.get(pid)!;
              const [times = [], values = []] = live.buffers[pid] ?? [];
              return (
                <LogChart
                  key={pid}
                  title={def.name}
                  unit={def.unit}
                  series={[{ key: pid, label: def.name, color: LOG_COLORS[0], times: times.map((t) => t - windowStart), values }]}
                  xMax={WINDOW_S}
                  hoverT={hoverT}
                  onHover={setHoverT}
                  height={150}
                />
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
