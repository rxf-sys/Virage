import { base64URLStringToBuffer } from '@simplewebauthn/browser';
import { api } from './api';
import { deviceName } from './passkey';
import type { PushDevice, PushStatus } from './types';

/**
 * What this browser can do: `ready`, `needsInstall` (iPhones only notify from the Home Screen),
 * `insecure` (needs https), `unsupported`, or the user has said no before (`blocked`).
 */
export type PushSupport = 'ready' | 'needsInstall' | 'insecure' | 'unsupported' | 'blocked';

const isAppleMobile = () => /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const registration = async () => ('serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : undefined);

export async function pushSupport(): Promise<PushSupport> {
  if (!window.isSecureContext) return 'insecure';
  if (!('PushManager' in window && 'Notification' in window)) return isAppleMobile() ? 'needsInstall' : 'unsupported';
  if (!(await registration())) return 'unsupported';
  return Notification.permission === 'denied' ? 'blocked' : 'ready';
}

/** Address of this browser at its push service, when it gets notifications. */
export async function ownEndpoint(): Promise<string | undefined> {
  const subscription = await (await registration())?.pushManager?.getSubscription();
  return subscription?.endpoint;
}

/** Asks for permission and registers this browser with the server. */
export async function enablePush({ publicKey, devices }: PushStatus): Promise<PushDevice> {
  // First, because Safari only asks right after a tap.
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Mitteilungen sind für Virage nicht erlaubt. Erlaube sie in den Einstellungen des Geräts.');
  const pushManager = (await navigator.serviceWorker.ready).pushManager;
  const existing = await pushManager.getSubscription();
  // One the server does not know may belong to an earlier key.
  if (existing && !devices.some(({ endpoint }) => endpoint === existing.endpoint)) await existing.unsubscribe();
  const subscription = await pushManager
    .subscribe({ userVisibleOnly: true, applicationServerKey: base64URLStringToBuffer(publicKey) })
    .catch((error: unknown) => {
      throw new Error('Der Browser konnte sich nicht bei seinem Mitteilungsdienst anmelden. Dafür braucht das Gerät eine Internetverbindung.', { cause: error });
    });
  const { endpoint, keys } = subscription.toJSON();
  return api.addPushDevice({ name: deviceName(navigator.userAgent), endpoint: endpoint!, keys: { p256dh: keys!.p256dh!, auth: keys!.auth! } });
}

/** Removes a device from the server; this browser also ends its subscription. */
export async function removePush(device: PushDevice): Promise<void> {
  await api.deletePushDevice(device.id);
  const subscription = await (await registration())?.pushManager?.getSubscription();
  if (subscription?.endpoint === device.endpoint) await subscription.unsubscribe();
}
