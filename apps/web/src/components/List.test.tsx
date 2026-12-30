import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { List, ListRow } from './List';

afterEach(cleanup);

const rows = (count: number) => Array.from({ length: count }, (_, i) => <ListRow key={i} title={`Eintrag ${i + 1}`} />);

describe('List', () => {
  it('shows the first entries and the rest on request', () => {
    render(<List limit={3}>{rows(5)}</List>);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Alle 5 anzeigen' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('fades in the rows that are added later, but not the ones it starts with', () => {
    const fading = () => screen.getAllByRole('listitem').map((row) => row.classList.contains('appears'));
    const { rerender } = render(<List>{rows(2)}</List>);
    expect(fading()).toEqual([false, false]);
    rerender(<List>{rows(3)}</List>);
    expect(fading()).toEqual([false, false, true]);
  });

  it('offers nothing to expand when everything fits', () => {
    render(<List limit={3}>{rows(3)}</List>);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
