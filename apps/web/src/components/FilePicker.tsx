import { type ChangeEvent, useId } from 'react';
import { AddLabel } from './AddLabel';

interface FilePickerProps {
  label: string;
  accept: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}

/** A button-styled file input. Keyboard accessible through the native input. */
export function FilePicker({ label, accept, multiple, disabled, onFiles }: FilePickerProps) {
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
        <AddLabel>{label}</AddLabel>
      </label>
    </span>
  );
}
