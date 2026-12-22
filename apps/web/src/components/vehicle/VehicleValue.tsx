import { AnimatePresence, motion } from 'motion/react';
import { type FormEvent, useState } from 'react';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { isoToday } from '../../lib/maintenance';
import { centsToInput, formatEuro, formatEuroDelta, parseEuro } from '../../lib/money';
import type { ValueEstimateInput } from '../../lib/types';
import { useAsync } from '../../lib/useAsync';
import { ErrorNotice } from '../ErrorNotice';
import { Field } from '../Field';
import { TableWrap } from '../TableWrap';

const formMotion = {
  initial: { opacity: 0, height: 0 },
  animate: { opacity: 1, height: 'auto' },
  exit: { opacity: 0, height: 0 },
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function EstimateForm({ busy, onSubmit }: { busy: boolean; onSubmit: (input: ValueEstimateInput) => Promise<boolean> }) {
  const [date, setDate] = useState(isoToday);
  const [value, setValue] = useState('');
  const [source, setSource] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    const valueCents = parseEuro(value);
    const next: Record<string, string> = {};
    if (!DATE_PATTERN.test(date)) next.date = 'Bitte ein Datum wählen.';
    if (valueCents === undefined || valueCents === null) next.value = 'Bitte einen Betrag wie 21.500,00 eingeben.';
    setErrors(next);
    if (Object.keys(next).length > 0 || valueCents === undefined || valueCents === null) return;
    const ok = await onSubmit({ date, valueCents, source: source.trim() || null, notes: null });
    if (ok) {
      setValue('');
      setSource('');
    }
  }

  return (
    <form className="inline-form" onSubmit={submit} noValidate aria-label="Schätzwert eintragen">
      <div className="inline-form__grid">
        <Field label="Datum" type="date" value={date} onChange={setDate} error={errors.date} />
        <Field label="Schätzwert" value={value} onChange={setValue} error={errors.value} hint="in Euro" inputMode="decimal" />
        <Field label="Quelle" value={source} onChange={setSource} hint="z. B. mobile.de, DAT, Gutachten" maxLength={120} />
      </div>
      <div className="inline-form__footer">
        <span className="muted">Der Wert wird mit der bis zu diesem Datum investierten Summe verglichen.</span>
        <button type="submit" className="btn btn--primary" disabled={busy}>
          Eintragen
        </button>
      </div>
    </form>
  );
}

/** Build tab: what went into the car (purchase, parts, service) against the estimated market value. */
export function VehicleValue({ vehicleId, refreshKey, onChanged }: { vehicleId: string; refreshKey: number; onChanged: () => void }) {
  const value = useAsync(() => api.getValue(vehicleId), [vehicleId, refreshKey]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error>();
  const [purchase, setPurchase] = useState<{ price: string; date: string } | null>(null);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      value.reload();
      onChanged();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function savePurchase(event: FormEvent) {
    event.preventDefault();
    if (!purchase) return;
    const cents = parseEuro(purchase.price);
    if (cents === undefined) {
      setError(new Error('Bitte den Kaufpreis als Betrag wie 25.000,00 eingeben.'));
      return;
    }
    if (purchase.date && !DATE_PATTERN.test(purchase.date)) {
      setError(new Error('Bitte ein gültiges Kaufdatum wählen.'));
      return;
    }
    if (await run(() => api.setPurchase(vehicleId, cents, purchase.date || null))) setPurchase(null);
  }

  const data = value.data;
  const latest = data?.estimates.at(-1);
  const difference = latest ? latest.valueCents - data!.invested.totalCents : null;

  return (
    <section className="card section" aria-labelledby="value-heading">
      <div className="section__header">
        <h2 id="value-heading">Wertentwicklung</h2>
        <button type="button" className="btn btn--small" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          Schätzwert eintragen
        </button>
      </div>
      {error && <ErrorNotice error={error} />}
      {value.error && <ErrorNotice error={value.error} onRetry={value.reload} />}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="collapsible" {...formMotion}>
            <EstimateForm
              busy={busy}
              onSubmit={async (input) => {
                const ok = await run(() => api.createValueEstimate(vehicleId, input));
                if (ok) setOpen(false);
                return ok;
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {data && (
        <>
          <dl className="value-stats">
            <div className="value-stat">
              <dt className="label">Investiert</dt>
              <dd>{formatEuro(data.invested.totalCents)}</dd>
              <dd className="value-stat__note">
                Kauf {formatEuro(data.invested.purchaseCents)} · Teile {formatEuro(data.invested.partsCents)} · Service{' '}
                {formatEuro(data.invested.serviceCents)}
              </dd>
            </div>
            <div className="value-stat">
              <dt className="label">Aktueller Schätzwert</dt>
              <dd>{latest ? formatEuro(latest.valueCents) : '–'}</dd>
              <dd className="value-stat__note">{latest ? `vom ${formatDate(latest.date)}` : 'noch keine Schätzung'}</dd>
            </div>
            <div className="value-stat">
              <dt className="label">Differenz</dt>
              <dd>{difference !== null ? formatEuroDelta(difference) : '–'}</dd>
              {difference !== null && (
                <dd className="value-stat__note">{difference < 0 ? 'Wert unter der investierten Summe' : 'Wert über der investierten Summe'}</dd>
              )}
            </div>
          </dl>

          {purchase === null ? (
            <p className="value-purchase">
              <span className="muted">
                {data.purchasePriceCents !== null
                  ? `Kaufpreis ${formatEuro(data.purchasePriceCents)}${data.purchaseDate ? ` am ${formatDate(data.purchaseDate)}` : ''}`
                  : 'Kein Kaufpreis hinterlegt.'}
              </span>
              <button
                type="button"
                className="btn btn--small"
                onClick={() => setPurchase({ price: centsToInput(data.purchasePriceCents), date: data.purchaseDate ?? '' })}
              >
                Kaufpreis bearbeiten
              </button>
            </p>
          ) : (
            <form className="value-purchase" onSubmit={savePurchase} aria-label="Kaufpreis">
              <Field
                label="Kaufpreis"
                value={purchase.price}
                onChange={(price) => setPurchase({ ...purchase, price })}
                hint="in Euro, leer für keinen"
                inputMode="decimal"
              />
              <Field label="Kaufdatum" type="date" value={purchase.date} onChange={(date) => setPurchase({ ...purchase, date })} />
              <button type="submit" className="btn btn--small btn--primary" disabled={busy}>
                Speichern
              </button>
              <button type="button" className="btn btn--small" onClick={() => setPurchase(null)}>
                Abbrechen
              </button>
            </form>
          )}

          {data.estimates.length > 0 && (
            <TableWrap label="Schätzwerte">
              <table className="value-table">
                <thead>
                  <tr>
                    <th scope="col">Datum</th>
                    <th scope="col" className="num">
                      Schätzwert
                    </th>
                    <th scope="col" className="num">
                      Investiert bis dahin
                    </th>
                    <th scope="col" className="num">
                      Differenz
                    </th>
                    <th scope="col">Quelle</th>
                    <th scope="col">
                      <span className="visually-hidden">Aktionen</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.estimates].reverse().map((e) => (
                    <tr key={e.id}>
                      <td>{formatDate(e.date)}</td>
                      <td className="num">{formatEuro(e.valueCents)}</td>
                      <td className="num">{formatEuro(e.investedCents)}</td>
                      <td className="num">{formatEuroDelta(e.valueCents - e.investedCents)}</td>
                      <td>{e.source ?? '–'}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn--small"
                          disabled={busy}
                          aria-label={`Schätzung vom ${formatDate(e.date)} entfernen`}
                          onClick={() => run(() => api.deleteValueEstimate(e.id))}
                        >
                          Entfernen
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </>
      )}
    </section>
  );
}
