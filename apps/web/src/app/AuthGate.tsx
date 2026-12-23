import { useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useNavigate } from 'react-router';
import { LOGIN_REQUIRED_EVENT } from '../lib/api';
import { loadChunk } from '../lib/chunks';
import { queries } from '../lib/queries';
import { clearSnapshot } from '../lib/snapshot';
import { AuthContext } from './auth';

const LoginPage = lazy(() => loadChunk(async () => ({ default: (await import('../pages/LoginPage')).LoginPage })));

/**
 * Shows the login page instead of the app once the server asks for a login.
 * The app starts without waiting for that answer, so logged-in visits lose no time.
 */
export function AuthGate() {
  const [locked, setLocked] = useState(false);
  const status = useQuery(queries.authStatus());
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { refetch } = status;

  const requireLogin = useCallback(() => {
    setLocked(true);
    clearSnapshot();
    // Passkeys may have been added since the page was opened.
    void refetch();
  }, [refetch]);

  useEffect(() => {
    if (locked) return;
    window.addEventListener(LOGIN_REQUIRED_EVENT, requireLogin);
    return () => window.removeEventListener(LOGIN_REQUIRED_EVENT, requireLogin);
  }, [locked, requireLogin]);

  const loginEnabled = status.data?.required ?? false;
  const context = useMemo(() => ({ loginEnabled, requireLogin }), [loginEnabled, requireLogin]);

  if (locked && status.data?.required) {
    return (
      <Suspense fallback={<p className="muted">Lade …</p>}>
        <LoginPage
          hasPasskeys={status.data.hasPasskeys}
          onLogin={(withCode) => {
            // Whoever logs in starts with data loaded for this login.
            queryClient.removeQueries({ type: 'inactive' });
            setLocked(false);
            if (withCode) void navigate('/access');
          }}
        />
      </Suspense>
    );
  }
  return (
    <AuthContext value={context}>
      <Outlet />
    </AuthContext>
  );
}
