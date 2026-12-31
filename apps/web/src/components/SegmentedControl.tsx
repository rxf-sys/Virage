import { type KeyboardEvent, useRef } from 'react';

interface SegmentedControlProps<T extends string> {
  label: string;
  options: readonly (readonly [value: T, label: string])[];
  value: T;
  onChange: (value: T) => void;
  /**
   * - `tabs` switch the panel with the id `panelId`; the tab has the id `tab-<value>`. They belong into the header of the page.
   * - `radio` picks a setting that applies at once.
   * - `buttons` start an action on the server, so arrow keys only move the focus of the browser, never the value.
   */
  kind: 'tabs' | 'radio' | 'buttons';
  panelId?: string;
  disabled?: boolean;
  small?: boolean;
  /** As wide as the page. */
  wide?: boolean;
}

const ROLES = { tabs: 'tablist', radio: 'radiogroup', buttons: 'group' } as const;
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

export function SegmentedControl<T extends string>({ label, options, value, onChange, kind, panelId, disabled, small, wide }: SegmentedControlProps<T>) {
  const ref = useRef<HTMLDivElement>(null);
  const roving = kind !== 'buttons';

  function handleKey(event: KeyboardEvent) {
    const step = STEPS[event.key];
    if (!roving || step === undefined) return;
    event.preventDefault();
    const index = options.findIndex(([option]) => option === value);
    const next = (index + step + options.length) % options.length;
    onChange(options[next]![0]);
    ref.current?.querySelectorAll('button')[next]?.focus();
  }

  return (
    <div
      ref={ref}
      className={kind === 'tabs' ? 'tabs' : `segmented${small ? ' segmented--small' : ''}${wide ? ' segmented--wide' : ''}`}
      role={ROLES[kind]}
      aria-label={label}
      onKeyDown={handleKey}
    >
      {options.map(([option, text]) => {
        const selected = option === value;
        return (
          <button
            key={option}
            type="button"
            className={kind === 'tabs' ? 'tabs__item' : 'segmented__item'}
            {...(kind === 'tabs' && { role: 'tab', id: `tab-${option}`, 'aria-selected': selected, 'aria-controls': panelId })}
            {...(kind === 'radio' && { role: 'radio', 'aria-checked': selected })}
            {...(kind === 'buttons' && { 'aria-pressed': selected })}
            tabIndex={roving && !selected ? -1 : undefined}
            disabled={disabled || (kind === 'buttons' && selected)}
            onClick={() => onChange(option)}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}
