import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { api, LOGIN_REQUIRED_EVENT } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import { LoginPage } from '../pages/LoginPage';
import { AuthContext } from './auth';

/**
 * Shows the login page instead of the app once the server asks for a login.
 * The app starts without waiting for that answer, so logged-in visits lose no time.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(false);
  const status = useAsync(() => api.authStatus(), []);
  const navigate = useNavigate();
  const { reload } = status;

  const requireLogin = useCallback(() => {
    setLocked(true);
    // Passkeys may have been added since the page was opened.
    reload();
  }, [reload]);

  useEffect(() => {
    if (locked) return;
    window.addEventListener(LOGIN_REQUIRED_EVENT, requireLogin);
    return () => window.removeEventListener(LOGIN_REQUIRED_EVENT, requireLogin);
  }, [locked, requireLogin]);

  const loginEnabled = status.data?.required ?? false;
  const context = useMemo(() => ({ loginEnabled, requireLogin }), [loginEnabled, requireLogin]);

  if (locked && status.data?.required) {
    return (
      <LoginPage
        hasPasskeys={status.data.hasPasskeys}
        onLogin={(withCode) => {
          setLocked(false);
          if (withCode) void navigate('/access');
        }}
      />
    );
  }
  return <AuthContext value={context}>{children}</AuthContext>;
}
