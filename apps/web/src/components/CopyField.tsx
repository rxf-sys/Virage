import { useId, useState } from 'react';
import { useAction } from '../lib/useAction';
import { ErrorNotice } from './ErrorNotice';

/** A value that is needed somewhere else, with a button that copies it. */
export function CopyField({ label, value }: { label: string; value: string }) {
  const id = useId();
  const { error, run } = useAction();
  const [copied, setCopied] = useState(false);
  return (
    <>
      <div className="field">
        <label className="field__label" htmlFor={id}>
          {label}
        </label>
        <input id={id} className="field__input" readOnly value={value} onFocus={(event) => event.target.select()} />
      </div>
      {error && <ErrorNotice error={error} />}
      {'clipboard' in navigator && (
        <div className="actions">
          <button type="button" className="btn" onClick={() => void run(() => navigator.clipboard.writeText(value).then(() => setCopied(true)))}>
            {copied ? 'Kopiert' : `${label} kopieren`}
          </button>
        </div>
      )}
    </>
  );
}
