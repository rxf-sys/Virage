import { useId } from 'react';

interface FileFieldProps {
  label: string;
  accept: string;
  onChange: (files: File[]) => void;
  hint?: string;
  error?: string;
}

/** One or more files in a form, next to `Field`. */
export function FileField({ label, accept, onChange, hint, error }: FileFieldProps) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="field field--wide">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="field__input"
        type="file"
        accept={accept}
        multiple
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        onChange={(e) => onChange(Array.from(e.target.files ?? []))}
      />
      {note && (
        <span id={`${id}-note`} className={error ? 'field__error' : 'field__hint'}>
          {note}
        </span>
      )}
    </div>
  );
}
