import { browserSupportsWebAuthn } from '@simplewebauthn/browser';
import { type FormEvent, useState } from 'react';
import { Field } from '../components/Field';
import { LogoMark } from '../components/Logo';
import { api } from '../lib/api';
import { describeAuthError, loginWithPasskey } from '../lib/passkey';

interface LoginPageProps {
  hasPasskeys: boolean;
  onLogin: (withCode: boolean) => void;
}

const CODE_COMMAND = 'docker exec virage node apps/server/dist/cli/login-code.js';

export function LoginPage({ hasPasskeys, onLogin }: LoginPageProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function run(login: () => Promise<void>, denied: string, withCode: boolean) {
    setBusy(true);
    setError(undefined);
    try {
      await login();
      onLogin(withCode);
    } catch (cause) {
      setError(describeAuthError(cause, denied));
      setBusy(false);
    }
  }

  function submitCode(event: FormEvent) {
    event.preventDefault();
    void run(() => api.loginWithCode(code), 'Der Code ist falsch, abgelaufen oder schon benutzt.', true);
  }

  const codeForm = (
    <form className="login__code" onSubmit={submitCode}>
      <p className="muted">Erzeuge auf dem Server einen Anmeldecode. Er gilt 15 Minuten und einmal.</p>
      <code className="login__command">{CODE_COMMAND}</code>
      <Field label="Anmeldecode" value={code} onChange={setCode} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} required />
      <button type="submit" className={hasPasskeys ? 'btn' : 'btn btn--primary'} disabled={busy}>
        Mit Code anmelden
      </button>
    </form>
  );

  return (
    <main className="login">
      <section className="card login__card">
        <LogoMark size={40} color="var(--label)" />
        <h1>Bei Virage anmelden</h1>
        {error && (
          <p className="notice notice--error" role="alert">
            {error}
          </p>
        )}
        {hasPasskeys ? (
          <>
            {browserSupportsWebAuthn() ? (
              <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void run(loginWithPasskey, 'Dieser Passkey ist hier nicht eingerichtet.', false)}>
                Mit Passkey anmelden
              </button>
            ) : (
              <p className="muted">Dieser Browser unterstützt keine Passkeys.</p>
            )}
            <details className="disclosure">
              <summary>Kein Passkey zur Hand?</summary>
              {codeForm}
            </details>
          </>
        ) : (
          <>
            <p>Es ist noch kein Passkey eingerichtet.</p>
            {codeForm}
          </>
        )}
      </section>
    </main>
  );
}
