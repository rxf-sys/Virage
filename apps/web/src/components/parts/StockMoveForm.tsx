import { useState } from 'react';
import { formatAmount, parseAmount, UNIT_SIGNS } from '../../lib/stock';
import type { StockItem } from '../../lib/types';
import { Field } from '../Field';
import { SheetForm } from '../Sheet';

interface StockMoveFormProps {
  item: StockItem;
  /** Whether something is taken out instead of put in. */
  take: boolean;
  onSubmit: (changeMilli: number) => Promise<unknown>;
}

export function StockMoveForm({ item, take, onSubmit }: StockMoveFormProps) {
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string>();

  function submit() {
    const milli = parseAmount(amount, item.unit);
    const problem = !milli
      ? 'Bitte eine Menge über 0 eingeben.'
      : take && milli > item.amountMilli
        ? `Im Lager sind nur ${formatAmount(item.amountMilli, item.unit)}.`
        : undefined;
    setError(problem);
    if (!milli || problem) return undefined;
    return () => onSubmit(take ? -milli : milli);
  }

  return (
    <SheetForm submitLabel={take ? 'Entnehmen' : 'Auffüllen'} onSubmit={submit}>
      <Field
        label={`Menge (${UNIT_SIGNS[item.unit]})`}
        value={amount}
        onChange={setAmount}
        error={error}
        hint={`Im Lager: ${formatAmount(item.amountMilli, item.unit)}`}
        inputMode="decimal"
        className="field--wide"
      />
    </SheetForm>
  );
}
