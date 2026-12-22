import { Link, useParams } from 'react-router';
import { ErrorNotice } from '../components/ErrorNotice';
import { LogoMark } from '../components/Logo';
import { TableWrap } from '../components/TableWrap';
import { api } from '../lib/api';
import { vehicleFacts } from '../lib/facts';
import { formatDate, formatNumber, vehicleTitle } from '../lib/format';
import { formatConsumption, formatLitres } from '../lib/fuel';
import { isoToday } from '../lib/maintenance';
import { formatEuro, formatEuroDelta } from '../lib/money';
import { describeDtc } from '../lib/obd/dtc';
import { DOCUMENT_CATEGORY_LABELS, PART_CATEGORY_LABELS, SERVICE_TYPE_LABELS } from '../lib/types';
import { useAsync } from '../lib/useAsync';

async function loadDossier(id: string) {
  const [vehicle, parts, versions, service, fuel, files, value, faultScans] = await Promise.all([
    api.getVehicle(id),
    api.listVehicleParts(id),
    api.listVersions(id),
    api.listVehicleService(id),
    api.getFuelLog(id),
    api.listFiles(id),
    api.getValue(id),
    api.listFaultScans(id),
  ]);
  return { vehicle, parts, versions, service, fuel, files, value, faultScans };
}

const byDate = (a: string, b: string) => a.localeCompare(b);

/** Printable vehicle record: master data, build, service history and documents. Saved as PDF via the browser's print dialog. */
export function DossierPage() {
  const { id = '' } = useParams();
  const dossier = useAsync(() => loadDossier(id), [id]);

  if (dossier.error) {
    return (
      <div className="page">
        <ErrorNotice error={dossier.error} onRetry={dossier.reload} />
        <Link to={`/vehicles/${id}`}>Zum Fahrzeug</Link>
      </div>
    );
  }
  if (!dossier.data) return <p className="muted">Lade Fahrzeugakte …</p>;

  const { vehicle: v, parts, versions, service, fuel, files, value, faultScans } = dossier.data;
  const installed = parts.filter((p) => p.status === 'installed').sort((a, b) => byDate(a.installedAt ?? a.createdAt, b.installedAt ?? b.createdAt));
  const history = [...service].sort((a, b) => byDate(b.date, a.date));
  const documents = files.filter((f) => f.kind === 'document');
  const latestEstimate = value.estimates.at(-1);
  const lastScan = faultScans[0];
  const partsTotal = installed.reduce((sum, p) => sum + (p.priceCents ?? 0) * p.quantity, 0);

  return (
    <article className="dossier" aria-labelledby="dossier-title">
      <div className="dossier__toolbar">
        <Link to={`/vehicles/${v.id}`} className="btn">
          Zurück
        </Link>
        <button type="button" className="btn btn--primary" onClick={() => window.print()}>
          Drucken oder als PDF sichern
        </button>
      </div>

      <header className="dossier__header">
        <LogoMark size={28} />
        <div>
          <p className="dossier__eyebrow">Fahrzeugakte</p>
          <h1 id="dossier-title">{vehicleTitle(v)}</h1>
          <p className="muted">
            {[v.licensePlate, v.mileageKm !== null ? `${formatNumber(v.mileageKm)} km` : null].filter(Boolean).join(' · ')}
            {' · '}Stand {formatDate(isoToday())}
          </p>
        </div>
      </header>

      <section className="dossier__section" aria-labelledby="dossier-facts">
        <h2 id="dossier-facts">Stammdaten</h2>
        <dl className="dossier__facts">
          {vehicleFacts(v).map(([label, text]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        {v.notes && <p>{v.notes}</p>}
      </section>

      <section className="dossier__section" aria-labelledby="dossier-value">
        <h2 id="dossier-value">Investition und Wert</h2>
        <dl className="dossier__facts">
          <div>
            <dt>Kaufpreis</dt>
            <dd>
              {v.purchasePriceCents !== null ? formatEuro(v.purchasePriceCents) : '–'}
              {v.purchaseDate && ` am ${formatDate(v.purchaseDate)}`}
            </dd>
          </div>
          <div>
            <dt>Teile</dt>
            <dd>{formatEuro(value.invested.partsCents)}</dd>
          </div>
          <div>
            <dt>Service</dt>
            <dd>{formatEuro(value.invested.serviceCents)}</dd>
          </div>
          <div>
            <dt>Investiert gesamt</dt>
            <dd>{formatEuro(value.invested.totalCents)}</dd>
          </div>
          <div>
            <dt>Letzter Schätzwert</dt>
            <dd>
              {latestEstimate
                ? `${formatEuro(latestEstimate.valueCents)} (${formatDate(latestEstimate.date)}${latestEstimate.source ? `, ${latestEstimate.source}` : ''})`
                : '–'}
            </dd>
          </div>
          <div>
            <dt>Differenz</dt>
            <dd>{latestEstimate ? formatEuroDelta(latestEstimate.valueCents - value.invested.totalCents) : '–'}</dd>
          </div>
        </dl>
      </section>

      <section className="dossier__section" aria-labelledby="dossier-parts">
        <h2 id="dossier-parts">Verbaute Teile</h2>
        {installed.length === 0 ? (
          <p className="muted">Keine verbauten Teile erfasst.</p>
        ) : (
          <TableWrap label="Verbaute Teile">
            <table className="dossier__table">
              <thead>
                <tr>
                  <th scope="col">Teil</th>
                  <th scope="col">Kategorie</th>
                  <th scope="col">Teilenummer</th>
                  <th scope="col">Verbaut</th>
                  <th scope="col">Eintragung</th>
                  <th scope="col" className="num">
                    Preis
                  </th>
                </tr>
              </thead>
              <tbody>
                {installed.map((p) => (
                  <tr key={p.id}>
                    <td>
                      {p.name}
                      {p.brand && ` · ${p.brand}`}
                      {p.quantity > 1 && ` (${p.quantity}×)`}
                    </td>
                    <td>{PART_CATEGORY_LABELS[p.category]}</td>
                    <td>{p.partNumber ?? '–'}</td>
                    <td>
                      {formatDate(p.installedAt)}
                      {p.installedMileageKm !== null && ` · ${formatNumber(p.installedMileageKm)} km`}
                    </td>
                    <td>{p.needsApproval ? 'nötig' : '–'}</td>
                    <td className="num">{p.priceCents !== null ? formatEuro(p.priceCents * p.quantity) : '–'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={5}>Summe</td>
                  <td className="num">{formatEuro(partsTotal)}</td>
                </tr>
              </tfoot>
            </table>
          </TableWrap>
        )}
      </section>

      {versions.length > 0 && (
        <section className="dossier__section" aria-labelledby="dossier-versions">
          <h2 id="dossier-versions">Versionen</h2>
          <ul className="dossier__list">
            {versions.map((version) => (
              <li key={version.id}>
                <strong>
                  V{version.number} {version.label}
                </strong>{' '}
                · {formatDate(version.createdAt)} · {version.partCount} {version.partCount === 1 ? 'Teil' : 'Teile'} ·{' '}
                {formatEuro(version.partsValueCents)}
                {version.note && <span className="muted"> · {version.note}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="dossier__section" aria-labelledby="dossier-service">
        <h2 id="dossier-service">Wartungshistorie</h2>
        {history.length === 0 ? (
          <p className="muted">Keine Wartung erfasst.</p>
        ) : (
          <TableWrap label="Wartungshistorie">
            <table className="dossier__table">
              <thead>
                <tr>
                  <th scope="col">Datum</th>
                  <th scope="col">Arbeit</th>
                  <th scope="col">Kilometer</th>
                  <th scope="col">Werkstatt</th>
                  <th scope="col" className="num">
                    Kosten
                  </th>
                </tr>
              </thead>
              <tbody>
                {history.map((s) => (
                  <tr key={s.id}>
                    <td>{formatDate(s.date)}</td>
                    <td>
                      {s.title}
                      {s.title !== SERVICE_TYPE_LABELS[s.type] && <span className="muted"> · {SERVICE_TYPE_LABELS[s.type]}</span>}
                    </td>
                    <td>{s.mileageKm !== null ? `${formatNumber(s.mileageKm)} km` : '–'}</td>
                    <td>{s.workshop ?? '–'}</td>
                    <td className="num">{s.costCents !== null ? formatEuro(s.costCents) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </section>

      {fuel.stats.entryCount > 0 && (
        <section className="dossier__section" aria-labelledby="dossier-fuel">
          <h2 id="dossier-fuel">Verbrauch</h2>
          <p>
            {fuel.stats.entryCount} Tankstopps · {formatLitres(fuel.stats.totalVolumeMl)} · {formatEuro(fuel.stats.totalCents)} · Durchschnitt{' '}
            {formatConsumption(fuel.stats.avgLitresPer100Km)}
          </p>
        </section>
      )}

      <section className="dossier__section" aria-labelledby="dossier-documents">
        <h2 id="dossier-documents">Dokumente</h2>
        {documents.length === 0 ? (
          <p className="muted">Keine Dokumente hinterlegt.</p>
        ) : (
          <ul className="dossier__list">
            {documents.map((d) => (
              <li key={d.id}>
                {d.originalName}
                <span className="muted">
                  {d.category && ` · ${DOCUMENT_CATEGORY_LABELS[d.category]}`}
                  {d.expiresOn && ` · gültig bis ${formatDate(d.expiresOn)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {lastScan && (
        <section className="dossier__section" aria-labelledby="dossier-faults">
          <h2 id="dossier-faults">Fehlerspeicher</h2>
          <p>
            Zuletzt {lastScan.action === 'clear' ? 'gelöscht' : 'ausgelesen'} am {formatDate(lastScan.createdAt)}
            {lastScan.action === 'read' && lastScan.stored.length + lastScan.pending.length === 0 && ': keine Fehler.'}
          </p>
          {lastScan.action === 'read' && lastScan.stored.length + lastScan.pending.length > 0 && (
            <ul className="dossier__list">
              {[...new Set([...lastScan.stored, ...lastScan.pending])].map((code) => (
                <li key={code}>
                  <strong>{code}</strong> {describeDtc(code).description}
                  {!lastScan.stored.includes(code) && <span className="muted"> · vorläufig</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <footer className="dossier__footer muted">Erstellt mit Virage</footer>
    </article>
  );
}
