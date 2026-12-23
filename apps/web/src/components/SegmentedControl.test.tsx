import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SegmentedControl } from './SegmentedControl';

const OPTIONS = [
  ['a', 'Alpha'],
  ['b', 'Beta'],
  ['c', 'Gamma'],
] as const;

afterEach(cleanup);

function Harness({ kind }: { kind: 'tabs' | 'radio' }) {
  const [value, setValue] = useState<'a' | 'b' | 'c'>('a');
  return <SegmentedControl kind={kind} label="Bereiche" options={OPTIONS} value={value} onChange={setValue} panelId="panel" />;
}

describe('SegmentedControl', () => {
  it('moves through tabs with the arrow keys and wraps around', () => {
    render(<Harness kind="tabs" />);
    const selected = () => screen.getByRole('tab', { selected: true });
    expect(selected().getAttribute('aria-controls')).toBe('panel');
    fireEvent.keyDown(selected(), { key: 'ArrowLeft' });
    expect(selected().textContent).toBe('Gamma');
    expect(document.activeElement).toBe(selected());
    fireEvent.keyDown(selected(), { key: 'ArrowRight' });
    expect(selected().textContent).toBe('Alpha');
  });

  it('is a single stop for the tab key', () => {
    render(<Harness kind="radio" />);
    expect(screen.getAllByRole('radio').map((el) => el.tabIndex)).toEqual([0, -1, -1]);
  });

  it('never starts an action by arrow key', () => {
    const onChange = vi.fn();
    render(<SegmentedControl kind="buttons" label="Status" options={OPTIONS} value="a" onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Alpha' }), { key: 'ArrowRight' });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Beta' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });
});
