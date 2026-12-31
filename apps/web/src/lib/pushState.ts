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

/** How this browser is known to its push service, when it gets notifications. */
export const ownSubscription = async () => (await registration())?.pushManager?.getSubscription();
