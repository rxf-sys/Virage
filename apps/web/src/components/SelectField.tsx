import { useId } from 'react';

interface SelectFieldProps<T extends string> {
  label: string;
  options: readonly (readonly [value: T, label: string])[];
  value: T;
  onChange: (value: T) => void;
  hint?: string;
  error?: string;
  /** Over the full width of a form. */
  wide?: boolean;
}

/** A labelled choice in a form, next to `Field`. */
export function SelectField<T extends string>({ label, options, value, onChange, hint, error, wide }: SelectFieldProps<T>) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={wide ? 'field field--wide' : 'field'}>
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <span className="select">
        <select
          id={id}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          onChange={(e) => onChange(e.target.value as T)}
        >
          {options.map(([option, text]) => (
            <option key={option} value={option}>
              {text}
            </option>
          ))}
        </select>
      </span>
      {note && (
        <span id={`${id}-note`} className={error ? 'field__error' : 'field__hint'}>
          {note}
        </span>
      )}
    </div>
  );
}
