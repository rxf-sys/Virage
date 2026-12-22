import path from 'node:path';

/** Second test server with the login turned on. Browsers allow passkeys on localhost without https. */
export const LOGIN_ORIGIN = 'http://localhost:3211';
export const LOGIN_DATA_DIR = path.join(import.meta.dirname, '.output-login-data');
