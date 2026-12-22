import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { BudgetBar } from '../components/BudgetBar';
import { ErrorNotice } from '../components/ErrorNotice';
import { Field } from '../components/Field';
import { PageHeader } from '../components/PageHeader';
import { TableWrap } from '../components/TableWrap';
import { api } from '../lib/api';
import { queries } from '../lib/queries';
import { formatDate } from '../lib/format';
import { centsToInput, formatEuro, parseEuro } from '../lib/money';
import {
  PART_CATEGORIES,
  PART_CATEGORY_LABELS,
  PART_STATUSES,
  PART_STATUS_LABELS,
  type PartCategory,
  type PartStatus,
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  type ProjectDetail,
  type UpdatedProject,
} from '../lib/types';

const toError = (error: unknown) => (error instanceof Error ? error : new Error(String(error)));

export function ProjectPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const project = useQuery(queries.project(id));
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<Error>();
  const [createdVersion, setCreatedVersion] = useState<UpdatedProject['createdVersion']>(null);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setActionError(undefined);
    try {
      await action();
      return true;
    } catch (error) {
      setActionError(toError(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function deleteProject() {
    setBusy(true);
    try {
      await api.deleteProject(id);
      navigate('/projects');
    } catch (error) {
      setActionError(toError(error));
      setBusy(false);
    }
  }

  if (project.error && !project.data) {
    return (
      <div className="page">
        <ErrorNotice error={project.error} onRetry={project.refetch} />
        <Link to="/projects">Zu den Projekten</Link>
      </div>
    );
  }
  if (!project.data) return <p className="muted">Lade Projekt …</p>;
  const p = project.data;

  return (
    <div className="page">
      <PageHeader
        eyebrow={<Link to={`/vehicles/${p.vehicleId}`}>{p.vehicleLabel}</Link>}
        title={p.title}
        description={p.completedAt ? `Abgeschlossen am ${formatDate(p.completedAt)}` : undefined}
        actions={
          <div className="actions">
            <button type="button" className="btn" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
              Bearbeiten
            </button>
            <button type="button" className="btn" onClick={() => setConfirmDelete(true)} disabled={busy}>
              Löschen
            </button>
          </div>
        }
      />

      <AnimatePresence>
        {confirmDelete && (
          <motion.div
            className="notice notice--danger"
            role="alertdialog"
            aria-label="Projekt löschen"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <span>Projekt mit allen Teilen löschen? Gespeicherte Versionen bleiben erhalten.</span>
            <div className="actions">
              <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
                Abbrechen
              </button>
              <button type="button" className="btn btn--danger" onClick={deleteProject} disabled={busy}>
                Endgültig löschen
              </button>
            </div>
          </motion.div>
        )}
        {createdVersion && (
          <motion.div
            className="notice notice--success"
            role="status"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <span>
              Version V{createdVersion.number} „{createdVersion.label}“ gespeichert.
            </span>
            <Link to={`/vehicles/${p.vehicleId}/compare?to=${createdVersion.id}`} className="btn btn--small">
              Änderungen ansehen
            </Link>
          </motion.div>
        )}
      </AnimatePresence>

      {actionError && <ErrorNotice error={actionError} />}

      {editing && (
        <ProjectEditForm
          project={p}
          busy={busy}
          onCancel={() => setEditing(false)}
          onSave={async (input) => {
            if (await run(() => api.updateProject(p.id, input))) setEditing(false);
          }}
        />
      )}

      <section className="card section project-overview" aria-label="Übersicht">
        <div className="segmented" role="group" aria-label="Status">
          {PROJECT_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              className="segmented__option"
              aria-pressed={p.status === status}
              disabled={busy || p.status === status}
              onClick={() =>
                run(async () => {
                  const updated = await api.updateProject(p.id, { status });
                  setCreatedVersion(updated.createdVersion);
                })
              }
            >
              {PROJECT_STATUS_LABELS[status]}
            </button>
          ))}
        </div>
        {p.description && <p className="project-overview__description">{p.description}</p>}
        <BudgetBar spentCents={p.spentCents} totalCents={p.totalCents} budgetCents={p.budgetCents} />
        {p.status !== 'done' && (
          <p className="muted project-overview__hint">Beim Abschließen speichert Virage den Stand des Fahrzeugs als neue Version.</p>
        )}
      </section>

      <section className="card section" aria-labelledby="parts-heading">
        <div className="section__header">
          <h2 id="parts-heading">Teile</h2>
        </div>
        {p.parts.length === 0 ? (
          <p className="muted">Noch keine Teile. Füge unten das erste Teil hinzu.</p>
        ) : (
          <TableWrap label="Teile">
            <table className="parts-table">
              <thead>
                <tr>
                  <th scope="col">Teil</th>
                  <th scope="col">Kategorie</th>
                  <th scope="col" className="num">
                    Menge
                  </th>
                  <th scope="col" className="num">
                    Preis
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="visually-hidden">Aktionen</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {p.parts.map((part) => (
                    <motion.tr
                      key={part.id}
                      layout
                      initial={{ opacity: 0 }}
                      className={part.status === 'removed' ? 'parts-table__row--removed' : undefined}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                    >
                      <td>
                        <span className="parts-table__name">{part.name}</span>
                        <span className="parts-table__meta">
                          {[part.brand, part.partNumber].filter(Boolean).join(' · ')}
                          {part.needsApproval && <span className="tag">Eintragung</span>}
                        </span>
                      </td>
                      <td>{PART_CATEGORY_LABELS[part.category]}</td>
                      <td className="num">{part.quantity}</td>
                      <td className="num">{part.priceCents !== null ? formatEuro(part.priceCents * part.quantity) : '–'}</td>
                      <td>
                        <label className="select select--compact">
                          <span className="visually-hidden">Status von {part.name}</span>
                          <select
                            value={part.status}
                            disabled={busy}
                            onChange={(e) => run(() => api.updatePart(part.id, { status: e.target.value as PartStatus }))}
                          >
                            {PART_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {PART_STATUS_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        </label>
                        {part.installedAt && part.status === 'installed' && (
                          <span className="parts-table__meta">seit {formatDate(part.installedAt)}</span>
                        )}
                      </td>
                      <td className="num">
                        <button
                          type="button"
                          className="btn btn--small"
                          disabled={busy}
                          aria-label={`${part.name} löschen`}
                          onClick={() => run(() => api.deletePart(part.id))}
                        >
                          Löschen
                        </button>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </TableWrap>
        )}
        <PartForm busy={busy} onAdd={(input) => run(() => api.createPart(p.id, input))} />
      </section>
    </div>
  );
}

interface ProjectEditFormProps {
  project: ProjectDetail;
  busy: boolean;
  onCancel: () => void;
  onSave: (input: { title: string; description: string | null; budgetCents: number | null }) => void;
}

function ProjectEditForm({ project, busy, onCancel, onSave }: ProjectEditFormProps) {
  const [title, setTitle] = useState(project.title);
  const [budget, setBudget] = useState(centsToInput(project.budgetCents));
  const [description, setDescription] = useState(project.description ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const budgetCents = parseEuro(budget);
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = 'Bitte einen Titel angeben.';
    if (budgetCents === undefined) next.budget = 'Bitte einen Betrag wie 1.500,00 eingeben.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    onSave({ title: title.trim(), description: description.trim() || null, budgetCents: budgetCents ?? null });
  }

  return (
    <form className="form card" onSubmit={submit} noValidate aria-label="Projekt bearbeiten">
      <div className="form__section">
        <Field label="Titel *" value={title} onChange={setTitle} error={errors.title} className="field--wide" maxLength={120} />
        <Field label="Budget" value={budget} onChange={setBudget} error={errors.budget} hint="in Euro" inputMode="decimal" />
        <Field label="Beschreibung" value={description} onChange={setDescription} multiline className="field--wide" />
      </div>
      <div className="form__actions">
        <button type="button" className="btn" onClick={onCancel}>
          Abbrechen
        </button>
        <button type="submit" className="btn btn--primary" disabled={busy}>
          Speichern
        </button>
      </div>
    </form>
  );
}

interface PartFormProps {
  busy: boolean;
  onAdd: (input: {
    name: string;
    brand: string | null;
    partNumber: string | null;
    category: PartCategory;
    priceCents: number | null;
    quantity: number;
    needsApproval: boolean;
  }) => Promise<boolean>;
}

function PartForm({ busy, onAdd }: PartFormProps) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [category, setCategory] = useState<PartCategory>('other');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [needsApproval, setNeedsApproval] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    const priceCents = parseEuro(price);
    const qty = Number(quantity);
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = 'Bitte einen Namen angeben.';
    if (priceCents === undefined) next.price = 'Bitte einen Betrag wie 89,90 eingeben.';
    if (!Number.isInteger(qty) || qty < 1 || qty > 999) next.quantity = 'Ganze Zahl von 1 bis 999.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const ok = await onAdd({
      name: name.trim(),
      brand: brand.trim() || null,
      partNumber: partNumber.trim() || null,
      category,
      priceCents: priceCents ?? null,
      quantity: qty,
      needsApproval,
    });
    if (ok) {
      setName('');
      setBrand('');
      setPartNumber('');
      setPrice('');
      setQuantity('1');
      setNeedsApproval(false);
    }
  }

  return (
    <form className="part-form" onSubmit={submit} noValidate aria-label="Teil hinzufügen">
      <h3 className="part-form__title">Teil hinzufügen</h3>
      <div className="part-form__grid">
        <Field label="Name *" value={name} onChange={setName} error={errors.name} maxLength={120} className="part-form__name" />
        <Field label="Hersteller" value={brand} onChange={setBrand} maxLength={60} />
        <Field label="Teilenummer" value={partNumber} onChange={setPartNumber} maxLength={60} />
        <div className="field">
          <label className="field__label" htmlFor="part-category">
            Kategorie
          </label>
          <span className="select">
            <select id="part-category" value={category} onChange={(e) => setCategory(e.target.value as PartCategory)}>
              {PART_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {PART_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </span>
        </div>
        <Field label="Stückpreis" value={price} onChange={setPrice} error={errors.price} hint="in Euro" inputMode="decimal" />
        <Field label="Menge" value={quantity} onChange={setQuantity} error={errors.quantity} inputMode="numeric" />
      </div>
      <div className="part-form__footer">
        <label className="checkbox">
          <input type="checkbox" checked={needsApproval} onChange={(e) => setNeedsApproval(e.target.checked)} />
          Eintragung oder Gutachten nötig
        </label>
        <button type="submit" className="btn btn--primary" disabled={busy}>
          Teil hinzufügen
        </button>
      </div>
    </form>
  );
}
