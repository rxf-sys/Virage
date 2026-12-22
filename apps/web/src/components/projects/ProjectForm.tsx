import { useState } from 'react';
import { centsToInput, parseEuro } from '../../lib/money';
import type { ProjectDetail } from '../../lib/types';
import { Field } from '../Field';
import { SheetForm } from '../Sheet';

interface ProjectFormProps {
  project: ProjectDetail;
  onSubmit: (input: { title: string; description: string | null; budgetCents: number | null }) => Promise<unknown>;
}

export function ProjectForm({ project, onSubmit }: ProjectFormProps) {
  const [title, setTitle] = useState(project.title);
  const [budget, setBudget] = useState(() => centsToInput(project.budgetCents));
  const [description, setDescription] = useState(project.description ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const budgetCents = parseEuro(budget);
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = 'Bitte einen Titel angeben.';
    if (budgetCents === undefined) next.budget = 'Bitte einen Betrag wie 1.500,00 eingeben.';
    setErrors(next);
    if (Object.keys(next).length > 0) return undefined;
    return () => onSubmit({ title: title.trim(), description: description.trim() || null, budgetCents: budgetCents ?? null });
  }

  return (
    <SheetForm submitLabel="Speichern" onSubmit={submit}>
      <Field label="Titel *" value={title} onChange={setTitle} error={errors.title} maxLength={120} className="field--wide" />
      <Field label="Budget" value={budget} onChange={setBudget} error={errors.budget} hint="in Euro" inputMode="decimal" />
      <Field label="Beschreibung" value={description} onChange={setDescription} multiline className="field--wide" />
    </SheetForm>
  );
}
