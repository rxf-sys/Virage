import { execFileSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { LOGIN_DATA_DIR, LOGIN_ORIGIN } from './loginServer';

/** The emergency access: the command an owner runs on the server. */
function createLoginCode(): string {
  const output = execFileSync('node', ['apps/server/dist/cli/login-code.js'], {
    env: { ...process.env, DATA_DIR: LOGIN_DATA_DIR, APP_ORIGIN: LOGIN_ORIGIN },
    encoding: 'utf8',
  });
  return /Login code: (\S+)/.exec(output)![1]!;
}

/** Gives the page a device that confirms passkey prompts by itself. */
async function addDevice(page: Page) {
  const client = await page.context().newCDPSession(page);
  await client.send('WebAuthn.enable');
  const { authenticatorId } = await client.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  return {
    /** Whether the user passes the fingerprint or face check. */
    verify: (isUserVerified: boolean) => client.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified }),
  };
}

const heading = (page: Page) => page.getByRole('heading', { level: 1 });

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
}

test('from the first code to a passkey, and back in after losing it', async ({ page, browser }) => {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) violations.push(message.text());
  });
  const device = await addDevice(page);

  // First visit: nothing but the login page, and no data without it.
  await page.goto('/projects');
  await expect(heading(page)).toHaveText('Bei Virage anmelden');
  await expectAccessible(page);
  expect((await page.request.get('/api/vehicles')).status()).toBe(401);
  expect((await page.request.get('/api/backup')).status()).toBe(401);

  // The code from the server opens the door and leads to the passkey setup.
  await page.getByLabel('Anmeldecode').fill(createLoginCode());
  await page.getByRole('button', { name: 'Mit Code anmelden' }).click();
  await expect(heading(page)).toHaveText('Zugang');
  await page.getByLabel('Name des Geräts').fill('Testgerät');
  await page.getByRole('button', { name: 'Passkey einrichten' }).click();
  await expect(page.getByText('Testgerät', { exact: true })).toBeVisible();
  await expect(page.getByText('Aktuelle Anmeldung')).toBeVisible();
  await expectAccessible(page);

  // The same device cannot be added twice.
  await page.getByRole('button', { name: 'Passkey einrichten' }).click();
  await expect(page.getByRole('alert')).toHaveText('Auf diesem Gerät ist schon ein Passkey eingerichtet.');

  // Log out, fail the fingerprint check, then log in with the passkey.
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await expect(heading(page)).toHaveText('Bei Virage anmelden');
  await expectAccessible(page);
  const login = page.getByRole('button', { name: 'Mit Passkey anmelden' });
  await device.verify(false);
  await login.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await device.verify(true);
  const accepted = page.waitForRequest((request) => request.url().endsWith('/api/auth/login'));
  await login.click();
  await expect(heading(page)).toHaveText('Zugang');
  expect((await page.request.get('/api/vehicles')).status()).toBe(200);

  // A recorded answer is worthless afterwards.
  const replay = await page.request.post('/api/auth/login', { data: (await accepted).postDataJSON() as object });
  expect(replay.status()).toBe(401);

  // A new browser without the passkey gets in with a new code.
  const other = await browser.newPage({ baseURL: LOGIN_ORIGIN });
  await addDevice(other);
  await other.goto('/');
  await other.getByRole('button', { name: 'Mit Passkey anmelden' }).waitFor();
  await other.getByText('Kein Passkey zur Hand?').click();
  await other.getByLabel('Anmeldecode').fill(createLoginCode());
  await other.getByRole('button', { name: 'Mit Code anmelden' }).click();
  await expect(heading(other)).toHaveText('Zugang');
  await other.getByLabel('Name des Geräts').fill('Neues Gerät');
  await other.getByRole('button', { name: 'Passkey einrichten' }).click();
  await expect(other.getByText('Neues Gerät', { exact: true })).toBeVisible();

  // Removing the lost device logs it out.
  await other.getByRole('button', { name: 'Aktionen für den Passkey Testgerät' }).click();
  await other.getByRole('menuitem', { name: 'Entfernen' }).click();
  await other.getByRole('button', { name: 'Entfernen' }).click();
  await expect(other.getByText('Testgerät', { exact: true })).toBeHidden();
  await page.goto('/');
  await expect(heading(page)).toHaveText('Bei Virage anmelden');
  await login.click();
  await expect(page.getByRole('alert')).toHaveText('Dieser Passkey ist hier nicht eingerichtet.');
  await other.close();

  expect(violations).toEqual([]);
});
