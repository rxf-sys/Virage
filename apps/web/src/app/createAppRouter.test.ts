import { createMemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { withViewTransitions } from './createAppRouter';

describe('withViewTransitions', () => {
  const original = createMemoryRouter([{ path: '*' }], { initialEntries: ['/vehicles/v1'] });
  const navigate = vi.spyOn(original, 'navigate').mockResolvedValue();
  const router = withViewTransitions(original);
  const optionsFor = (to: string) => {
    // A link always hands over all of its options.
    void router.navigate(to, { replace: false, viewTransition: undefined });
    return navigate.mock.lastCall?.[1];
  };

  it('animates the way to another page', () => {
    expect(optionsFor('/projects')).toMatchObject({ viewTransition: true });
    expect(optionsFor('/projects?status=done')).toMatchObject({ viewTransition: true });
  });

  it('changes tabs of a page at once', () => {
    expect(optionsFor('?tab=data')).toMatchObject({ viewTransition: false });
    expect(optionsFor('/vehicles/v1?tab=data')).toMatchObject({ viewTransition: false });
  });

  it('passes steps in the history on', () => {
    void router.navigate(-1);
    expect(navigate.mock.lastCall).toEqual([-1]);
  });
});
