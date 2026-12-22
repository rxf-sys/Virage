import { startAuthentication, startRegistration, WebAuthnError } from '@simplewebauthn/browser';
import { api, ApiError } from './api';
import type { Passkey } from './types';

/** Asks the device for a passkey of this server and opens a session with it. */
export async function loginWithPasskey(): Promise<void> {
  const response = await startAuthentication({ optionsJSON: await api.loginOptions() });
  await api.login(response);
}

/** Creates a passkey on this device and registers it with the server. */
export async function createPasskey(name: string): Promise<Passkey> {
  const response = await startRegistration({ optionsJSON: await api.passkeyOptions() });
  return api.addPasskey(name, response);
}

/** A message for the user; `denied` is used when the server rejects what was entered. */
export function describeAuthError(error: unknown, denied: string): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return denied;
    if (error.status === 429) return 'Zu viele Versuche. Bitte warte eine Minute.';
    if (error.status === 409) return 'Dieser Passkey ist schon eingerichtet.';
    return 'Der Server hat die Anfrage abgelehnt. Bitte versuche es noch einmal.';
  }
  if (error instanceof WebAuthnError && error.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') {
    return 'Auf diesem Gerät ist schon ein Passkey eingerichtet.';
  }
  if (error instanceof Error && ['NotAllowedError', 'AbortError'].includes(error.name)) {
    return 'Abgebrochen, abgelaufen oder kein passender Passkey auf diesem Gerät.';
  }
  return 'Das hat nicht geklappt. Bitte prüfe die Verbindung und versuche es noch einmal.';
}

/** Suggested name for a passkey made in this browser. */
export function deviceName(userAgent: string): string {
  const devices: [RegExp, string][] = [
    [/iPhone/, 'iPhone'],
    [/iPad/, 'iPad'],
    [/Android/, 'Android'],
    [/Macintosh/, 'Mac'],
    [/Windows/, 'Windows-PC'],
    [/Linux/, 'Linux-PC'],
  ];
  return devices.find(([pattern]) => pattern.test(userAgent))?.[1] ?? 'Mein Gerät';
}
