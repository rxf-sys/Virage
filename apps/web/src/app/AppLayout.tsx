import { lazy, type ReactNode, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useOutlet } from 'react-router';
import { ConnectionState } from '../components/offline/ConnectionState';
import { loadChunk } from '../lib/chunks';
import { isSearchShortcut } from '../lib/shortcuts';
import { useTheme } from '../lib/theme';
import { useCompactLayout } from '../lib/useMediaQuery';
import { useServerHealth } from '../lib/useServerHealth';
import type { ShellState } from './shell';
import { Sidebar } from './Sidebar';
import { TabBar } from './TabBar';
import { useScrollMemory } from './useScrollMemory';

const CommandPalette = lazy(() => loadChunk(async () => ({ default: (await import('./CommandPalette')).CommandPalette })));

export function AppLayout() {
  const location = useLocation();
  const compact = useCompactLayout();
  const serverStatus = useServerHealth();
  const { choice, choose } = useTheme();
  const [searching, setSearching] = useState(false);
  const openSearch = useCallback(() => setSearching(true), []);
  const shell: ShellState = { theme: choice, chooseTheme: choose, serverStatus, openSearch };
  const outlet = useOutlet(shell);
  const applyScroll = useScrollMemory();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isSearchShortcut(event)) return;
      event.preventDefault();
      // What is typed into an open form must not get lost.
      if (!document.querySelector('[role="dialog"], [role="alertdialog"]')) openSearch();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openSearch]);

  return (
    <div className={compact ? 'shell shell--compact' : 'shell'}>
      {!compact && <Sidebar {...shell} />}
      <main className="content">
        <ConnectionState status={serverStatus} />
        <PageColumn key={location.pathname} onEnter={applyScroll}>
          {outlet}
        </PageColumn>
      </main>
      {compact && <TabBar />}
      {searching && (
        <Suspense fallback={null}>
          <CommandPalette onClose={() => setSearching(false)} />
        </Suspense>
      )}
    </div>
  );
}

function PageColumn({ onEnter, children }: { onEnter: () => () => void; children: ReactNode }) {
  const enter = useRef(onEnter);
  // The effect of the page itself, not of the layout: it ends before the page is taken out of the document.
  useLayoutEffect(() => enter.current(), []);
  return <div className="content__column">{children}</div>;
}
