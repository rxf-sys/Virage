import { useOutletContext } from 'react-router';
import type { ThemeChoice } from '../lib/theme';
import type { ServerStatus } from '../lib/useServerHealth';

/** What the layout knows and the settings page shows too. */
export interface ShellState {
  theme: ThemeChoice;
  chooseTheme: (choice: ThemeChoice) => void;
  serverStatus: ServerStatus;
  openSearch: () => void;
}

export const useShell = () => useOutletContext<ShellState>();
