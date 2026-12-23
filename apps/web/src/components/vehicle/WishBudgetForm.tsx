import { useState } from 'react';
import { centsToInput, parseEuro } from '../../lib/money';
import { Field } from '../Field';
import { SheetForm } from '../Sheet';

interface WishBudgetFormProps {
  budgetCents: number | null;
  onSubmit: (budgetCents: number | null) => Promise<unknown>;
}

export function WishBudgetForm({ budgetCents, onSubmit }: WishBudgetFormProps) {
  const [budget, setBudget] = useState(() => centsToInput(budgetCents));
  const [error, setError] = useState<string>();

  function submit() {
    const cents = parseEuro(budget);
    setError(cents === undefined ? 'Bitte einen Betrag wie 2.000,00 eingeben.' : undefined);
    return cents === undefined ? undefined : () => onSubmit(cents);
  }

  return (
    <SheetForm submitLabel="Speichern" onSubmit={submit}>
      <Field label="Budget" value={budget} onChange={setBudget} error={error} hint="in Euro, leer für kein Budget" inputMode="decimal" className="field--wide" />
    </SheetForm>
  );
}
