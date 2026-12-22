import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { useLocation, useOutlet } from 'react-router';
import { DURATION, EASE_OUT } from '../lib/motion';
import { useTheme } from '../lib/theme';
import { useCompactLayout } from '../lib/useMediaQuery';
import { useServerHealth } from '../lib/useServerHealth';
import type { ShellState } from './shell';
import { Sidebar } from './Sidebar';
import { TabBar } from './TabBar';
import { useScrollMemory } from './useScrollMemory';

export function AppLayout() {
  const location = useLocation();
  const compact = useCompactLayout();
  const serverStatus = useServerHealth();
  const { choice, choose } = useTheme();
  const shell: ShellState = { theme: choice, chooseTheme: choose, serverStatus };
  const outlet = useOutlet(shell);
  const applyScroll = useScrollMemory();

  return (
    <div className={compact ? 'shell shell--compact' : 'shell'}>
      {!compact && <Sidebar {...shell} />}
      <main className="content">
        <AnimatePresence mode="wait" initial={false}>
          <PageTransition key={location.pathname} onEnter={applyScroll}>
            {outlet}
          </PageTransition>
        </AnimatePresence>
      </main>
      {compact && <TabBar />}
    </div>
  );
}

function PageTransition({ onEnter, children }: { onEnter: () => void; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const enter = useRef(onEnter);
  useLayoutEffect(() => {
    enter.current();
  }, []);

  return (
    <motion.div
      className="content__column"
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduceMotion ? undefined : { opacity: 0 }}
      transition={{ duration: DURATION.base, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}
