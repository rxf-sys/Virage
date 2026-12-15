import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ status: 'ok' }), { status: 200 })),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('shows the garage on the start page', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Meine Garage' })).toBeTruthy();
  });

  it('navigates via the sidebar', async () => {
    renderAt('/');
    await act(async () => {
      fireEvent.click(screen.getByRole('link', { name: 'Live-Daten' }));
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Live-Daten' })).toBeTruthy();
  });

  it('shows the server status from the health endpoint', async () => {
    renderAt('/');
    expect(await screen.findByText('Server verbunden')).toBeTruthy();
  });

  it('shows a not-found page for unknown routes', async () => {
    renderAt('/does-not-exist');
    expect(await screen.findByRole('heading', { name: 'Diese Seite gibt es nicht' })).toBeTruthy();
  });
});
