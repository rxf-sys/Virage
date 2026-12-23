import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { ErrorNotice } from '../components/ErrorNotice';
import { List, ListRow, ListText } from '../components/List';
import { PageHeader } from '../components/PageHeader';
import { Section } from '../components/Section';
import { api } from '../lib/api';
import { describeScan, diffUnits, type PartChange, scanTitle, type UnitChange } from '../lib/codings';
import { versionLabel } from '../lib/logs';
import { queries } from '../lib/queries';
import type { CodedPart } from '../lib/types';
import { useAction } from '../lib/useAction';
import { NotFoundPage } from './NotFoundPage';

/** One Auto-Scan: what has changed since another one, and the coding of every control unit. */
export function CodingPage() {
  const { id = '', scanId = '' } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const scans = useQuery(queries.vehicleCodingScans(id));
  const versions = useQuery(queries.vehicleVersions(id));
  const { busy, error, run } = useAction();

  if (scans.error && !scans.data) return <ErrorNotice error={scans.error} onRetry={scans.refetch} />;
  if (!scans.data) return <p className="muted">Lade Auto-Scan …</p>;
  const index = scans.data.findIndex((s) => s.id === scanId);
  const scan = scans.data[index];
  if (!scan) return <NotFoundPage />;
  const others = scans.data.filter((s) => s.id !== scan.id);
  const other = others.find((s) => s.id === params.get('compare')) ?? scans.data[index + 1];
  const changes = other && diffUnits(other.units, scan.units);

  async function deleteScan() {
    if (await run(() => api.deleteCodingScan(scanId))) navigate(`/vehicles/${id}?tab=data`);
  }

  return (
    <div className="page">
      <PageHeader
        back={{ to: `/vehicles/${id}?tab=data`, label: 'Daten' }}
        title={scanTitle(scan)}
        description={describeScan(scan, versions.data)}
        menu={{
          label: 'Aktionen für den Auto-Scan',
          disabled: busy,
          items: [
            { label: 'Protokoll herunterladen', href: `/api/coding-scans/${scan.id}/file`, download: true, prominent: true },
            {
              label: 'Auto-Scan löschen',
              onAction: () => void deleteScan(),
              confirm: { title: 'Auto-Scan löschen?', text: 'Der Auto-Scan wird mit dem Protokoll endgültig gelöscht.', confirmLabel: 'Endgültig löschen' },
            },
          ],
        }}
      />

      {error && <ErrorNotice error={error} />}

      <section className="card log-controls" aria-label="Zuordnung und Vergleich">
        <div className="log-controls__row">
          <label className="select">
            <span className="field__label">Version</span>
            <select value={scan.versionId ?? ''} disabled={busy} onChange={(e) => void run(() => api.updateCodingScan(scan.id, e.target.value || null))}>
              <option value="">Ohne Version</option>
              {versions.data?.map((v) => (
                <option key={v.id} value={v.id}>
                  V{v.number} · {v.label}
                </option>
              ))}
            </select>
          </label>
          {others.length > 0 && (
            <label className="select">
              <span className="field__label">Vergleichen mit</span>
              <select value={other?.id ?? ''} onChange={(e) => setParams(e.target.value ? { compare: e.target.value } : {}, { replace: true })}>
                {!other && <option value="">Kein früherer Scan</option>}
                {others.map((s) => (
                  <option key={s.id} value={s.id}>
                    {[scanTitle(s), versionLabel(versions.data, s.versionId)].filter(Boolean).join(' · ')}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </section>

      {other && changes && (
        <Section title="Änderungen">
          <p className="muted">
            Gegenüber dem {scanTitle(other)}
            {changes.length === 0 && ' hat sich nichts geändert'}.
          </p>
          {changes.length > 0 && (
            <List label="Änderungen">
              {changes.map((change) => (
                <ChangedUnit key={change.address} change={change} />
              ))}
            </List>
          )}
        </Section>
      )}

      <Section title="Steuergeräte">
        <List label="Steuergeräte" limit={10}>
          {scan.units.map((unit) => (
            <ListRow key={unit.address} leading={<code className="fault__code">{unit.address}</code>} title={unit.name}>
              <PartText part={unit} />
              {unit.subsystems.map((subsystem) => (
                <PartText key={subsystem.number} part={subsystem} label={`Untergerät ${subsystem.number}`} />
              ))}
            </ListRow>
          ))}
        </List>
      </Section>
    </div>
  );
}

const KIND_TEXTS: Partial<Record<UnitChange['kind'], string>> = {
  added: 'Neu im Scan',
  removed: 'Nicht mehr im Scan',
  unreachable: 'War nicht erreichbar',
};

function ChangedUnit({ change: { address, name, kind, changes } }: { change: UnitChange }) {
  return (
    <ListRow leading={<code className="fault__code">{address}</code>} title={name}>
      {KIND_TEXTS[kind] && <ListText>{KIND_TEXTS[kind]}</ListText>}
      {changes.map((change) => (
        <ChangedPart key={change.field} change={change} />
      ))}
    </ListRow>
  );
}

/** Long codings look alike, so the bytes say more than the two texts. */
function ChangedPart({ change: { field, from, to, bytes } }: { change: PartChange }) {
  if (bytes.length === 0) {
    return (
      <ListText>
        {field}: <span className="coding">{from ?? '–'}</span> → <span className="coding">{to ?? '–'}</span>
      </ListText>
    );
  }
  return bytes.map((byte) => (
    <ListText key={byte}>
      {field}, {byte}
    </ListText>
  ));
}

function PartText({ part, label }: { part: CodedPart; label?: string }) {
  const text = [label, part.partNumber, part.component].filter(Boolean).join(' · ');
  return (
    <>
      <ListText>{text || 'Nicht erreichbar'}</ListText>
      {part.coding && (
        <ListText>
          <span className="coding">{part.coding}</span>
        </ListText>
      )}
    </>
  );
}
