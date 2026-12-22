import path from 'node:path';
import { loadConfig } from '../config.js';
import { restoreBackup } from '../restore.js';

const [archive, ...rest] = process.argv.slice(2);
if (!archive || rest.length > 0) {
  console.error('Usage: node dist/cli/restore.js <backup.zip>\nReplaces the data in DATA_DIR. Stop the server first.');
  process.exit(2);
}

const { dataDir, migrationsDir } = loadConfig();
try {
  const result = await restoreBackup(path.resolve(archive), dataDir, migrationsDir);
  console.log(`Restored the backup of ${result.createdAt} with ${result.uploads} uploads to ${dataDir}.`);
  if (result.previousData) console.log(`The replaced data was kept in ${result.previousData}.`);
} catch (error) {
  console.error(`Restore failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
