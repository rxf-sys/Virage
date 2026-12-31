import { type ChangeEvent, useId } from 'react';
import { ActionLabel } from './ActionLabel';

interface FilePickerProps {
  label: string;
  accept: string;
  multiple?: boolean;
  disabled?: boolean;
  /** Shows the label on phones as well, for buttons that a plus sign does not explain. */
  keepWords?: boolean;
  onFiles: (files: File[]) => void;
}

/** A button-styled file input. Keyboard accessible through the native input. */
export function FilePicker({ label, accept, multiple, disabled, keepWords, onFiles }: FilePickerProps) {
  const id = useId();
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length > 0) onFiles(files);
  }
  return (
    <span className="file-picker">
      <input id={id} type="file" accept={accept} multiple={multiple} disabled={disabled} onChange={handleChange} className="file-picker__input" />
      <label htmlFor={id} className={`btn btn--small${disabled ? ' btn--disabled' : ''}`}>
        {keepWords ? label : <ActionLabel>{label}</ActionLabel>}
      </label>
    </span>
  );
}
