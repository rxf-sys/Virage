import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from '../config.js';
import { openDatabase } from '../db/client.js';
import { CODE_MINUTES, createLoginCode } from '../sessions.js';

const { appOrigin, dataDir, migrationsDir, backupsDir } = loadConfig();
const file = path.join(dataDir, 'virage.db');
if (!appOrigin) {
  console.error('The login is off. Set APP_ORIGIN to turn it on.');
  process.exit(1);
}
if (!fs.existsSync(file)) {
  console.error(`No database in ${dataDir}. Start the server once or check DATA_DIR.`);
  process.exit(1);
}

const { sqlite, orm } = openDatabase(file, migrationsDir, backupsDir);
console.log(`Login code: ${createLoginCode(orm)}\nValid once within ${CODE_MINUTES} minutes at ${appOrigin}`);
sqlite.close();
