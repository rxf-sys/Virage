import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { type FormEvent, useState } from 'react';
import { api } from '../../lib/api';
import { queries } from '../../lib/queries';
import { parseInteger } from '../../lib/format';
import { centsToInput, formatEuro, parseEuro } from '../../lib/money';
import {
  PART_CATEGORIES,
  PART_CATEGORY_LABELS,
  type PartCategory,
  WISH_PRIORITIES,
  WISH_PRIORITY_LABELS,
  type WishItem,
  type WishCreate,
  type WishPriority,
} from '../../lib/types';
import { ErrorNotice } from '../ErrorNotice';
import { Field } from '../Field';
import { List, ListRow, ListText, ListValue } from '../List';
import { StatusPill } from '../StatusPill';

const formMotion = {
  initial: { opacity: 0, height: 0 },
  animate: { opacity: 1, height: 'auto' },
  exit: { opacity: 0, height: 0 },
};

const PRIORITY_PILL: Record<WishPriority, string> = { high: 'due-overdue', medium: 'due-soon', low: 'due-ok' };

function WishForm({ busy, onSubmit }: { busy: boolean; onSubmit: (input: WishCreate) => Promise<boolean> }) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<PartCategory>('other');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [url, setUrl] = useState('');
  const [priority, setPriority] = useState<WishPriority>('medium');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    const priceCents = parseEuro(price);
    const qty = parseInteger(quantity);
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Bitte einen Namen eingeben.';
    if (priceCents === undefined) next.price = 'Bitte einen Betrag wie 899,00 eingeben.';
    if (!qty || qty < 1) next.quantity = 'Bitte eine Anzahl ab 1 eingeben.';
    if (url.trim() && !/^https?:\/\//i.test(url.trim())) next.url = 'Bitte eine Adresse mit https:// eingeben.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const ok = await onSubmit({
      name: name.trim(),
      brand: brand.trim() || null,
      category,
      priceCents: priceCents ?? null,
      quantity: qty ?? 1,
      url: url.trim() || null,
      priority,
      notes: null,
    });
    if (ok) {
      setName('');
      setBrand('');
      setPrice('');
      setQuantity('1');
      setUrl('');
    }
  }

  return (
    <form className="inline-form" onSubmit={submit} noValidate aria-label="Wunsch hinzufügen">
      <div className="inline-form__grid">
        <Field label="Teil" value={name} onChange={setName} error={errors.name} maxLength={120} />
        <Field label="Marke" value={brand} onChange={setBrand} maxLength={80} />
        <div className="field">
          <label className="field__label" htmlFor="wish-category">
            Kategorie
          </label>
          <span className="select">
            <select id="wish-category" value={category} onChange={(e) => setCategory(e.target.value as PartCategory)}>
              {PART_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {PART_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </span>
        </div>
        <Field label="Preis" value={price} onChange={setPrice} error={errors.price} hint="pro Stück, in Euro" inputMode="decimal" />
        <Field label="Anzahl" value={quantity} onChange={setQuantity} error={errors.quantity} inputMode="numeric" />
        <div className="field">
          <label className="field__label" htmlFor="wish-priority">
            Priorität
          </label>
          <span className="select">
            <select id="wish-priority" value={priority} onChange={(e) => setPriority(e.target.value as WishPriority)}>
              {WISH_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {WISH_PRIORITY_LABELS[p]}
                </option>
              ))}
            </select>
          </span>
        </div>
        <Field label="Link zum Händler" value={url} onChange={setUrl} error={errors.url} type="url" className="field--wide" />
      </div>
      <div className="inline-form__footer">
        <span className="muted">Später mit einem Klick in ein Projekt übernehmen.</span>
        <button type="submit" className="btn btn--primary" disabled={busy}>
          Hinzufügen
        </button>
      </div>
    </form>
  );
}

/** Build tab: parts the owner wants, with dealer links, priority and a budget. */
export function VehicleWishlist({ vehicleId }: { vehicleId: string }) {
  const wishlist = useQuery(queries.vehicleWishlist(vehicleId));
  const projects = useQuery(queries.vehicleProjects(vehicleId));
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error>();
  const [budget, setBudget] = useState<string | null>(null);
  const [moveTarget, setMoveTarget] = useState<Record<string, string>>({});

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const data = wishlist.data;
  const openProjects = projects.data?.filter((p) => p.status !== 'done') ?? [];
  const lineTotal = (item: WishItem) => (item.priceCents === null ? null : item.priceCents * item.quantity);

  async function saveBudget(event: FormEvent) {
    event.preventDefault();
    const cents = parseEuro(budget ?? '');
    if (cents === undefined) {
      setError(new Error('Bitte das Budget als Betrag wie 2.000,00 eingeben.'));
      return;
    }
    if (await run(() => api.setWishlistBudget(vehicleId, cents))) setBudget(null);
  }

  return (
    <section className="card section" aria-labelledby="wishlist-heading">
      <div className="section__header">
        <h2 id="wishlist-heading">Wunschliste</h2>
        <button type="button" className="btn btn--small" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          Wunsch hinzufügen
        </button>
      </div>
      {error && <ErrorNotice error={error} />}
      {wishlist.error && <ErrorNotice error={wishlist.error} onRetry={wishlist.refetch} />}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="collapsible" {...formMotion}>
            <WishForm
              busy={busy}
              onSubmit={async (input) => {
                const ok = await run(() => api.createWish(vehicleId, input));
                if (ok) setOpen(false);
                return ok;
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {data && (
        <div className="wish-summary">
          <div>
            <span className="label">Summe</span>
            <strong>{formatEuro(data.totalCents)}</strong>
            {data.unpricedCount > 0 && <span className="muted"> + {data.unpricedCount} ohne Preis</span>}
          </div>
          {budget === null ? (
            <div>
              <span className="label">Budget</span>
              <strong>{data.budgetCents !== null ? formatEuro(data.budgetCents) : '–'}</strong>
              {data.budgetCents !== null && (
                <span className={data.totalCents > data.budgetCents ? 'wish-summary__over' : 'muted'}>
                  {' '}
                  {data.totalCents > data.budgetCents
                    ? `${formatEuro(data.totalCents - data.budgetCents)} drüber`
                    : `${formatEuro(data.budgetCents - data.totalCents)} übrig`}
                </span>
              )}
              <button type="button" className="btn btn--small" onClick={() => setBudget(centsToInput(data.budgetCents))}>
                Budget festlegen
              </button>
            </div>
          ) : (
            <form className="wish-summary__budget" onSubmit={saveBudget}>
              <Field label="Budget" value={budget} onChange={setBudget} hint="in Euro, leer für kein Budget" inputMode="decimal" />
              <button type="submit" className="btn btn--small btn--primary" disabled={busy}>
                Speichern
              </button>
              <button type="button" className="btn btn--small" onClick={() => setBudget(null)}>
                Abbrechen
              </button>
            </form>
          )}
        </div>
      )}

      {data?.items.length === 0 && <p className="muted">Noch nichts auf der Wunschliste.</p>}
      {data && data.items.length > 0 && (
        <List>
          {data.items.map((item) => {
            const total = lineTotal(item);
            const target = moveTarget[item.id] ?? openProjects[0]?.id ?? '';
            return (
              <ListRow
                key={item.id}
                title={
                  <>
                    {item.name}
                    {item.brand && <span className="wish__brand"> · {item.brand}</span>}
                  </>
                }
                trailing={
                  <>
                    <StatusPill status={PRIORITY_PILL[item.priority]} label={WISH_PRIORITY_LABELS[item.priority]} />
                    <ListValue>{total !== null ? formatEuro(total) : '–'}</ListValue>
                  </>
                }
                wrapActions
                actions={
                  <>
                    {openProjects.length > 0 && (
                      <>
                        <label className="select">
                          <span className="visually-hidden">Projekt für {item.name}</span>
                          <select value={target} onChange={(e) => setMoveTarget((m) => ({ ...m, [item.id]: e.target.value }))}>
                            {openProjects.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.title}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          className="btn btn--small"
                          disabled={busy || !target}
                          onClick={() => run(() => api.moveWish(item.id, target))}
                        >
                          Ins Projekt
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="btn btn--small"
                      disabled={busy}
                      aria-label={`${item.name} entfernen`}
                      onClick={() => run(() => api.deleteWish(item.id))}
                    >
                      Entfernen
                    </button>
                  </>
                }
              >
                <ListText>
                  {PART_CATEGORY_LABELS[item.category]}
                  {item.quantity > 1 && item.priceCents !== null && ` · ${item.quantity} × ${formatEuro(item.priceCents)}`}
                  {item.url && (
                    <>
                      {' · '}
                      <a href={item.url} target="_blank" rel="noreferrer noopener">
                        Zum Händler
                      </a>
                    </>
                  )}
                </ListText>
              </ListRow>
            );
          })}
        </List>
      )}
    </section>
  );
}
