import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig', () => {
  it('keeps seven daily backups below the data directory by default', () => {
    expect(loadConfig({ DATA_DIR: '/data' })).toMatchObject({ backupsDir: path.resolve('/data/backups'), backupKeep: 7 });
    // docker compose passes unset variables as empty strings
    expect(loadConfig({ BACKUP_KEEP: '', BACKUP_DIR: '' }).backupKeep).toBe(7);
  });

  it('accepts another backup directory and turning backups off', () => {
    expect(loadConfig({ BACKUP_DIR: '/mnt/nas', BACKUP_KEEP: '0' })).toMatchObject({ backupsDir: path.resolve('/mnt/nas'), backupKeep: 0 });
  });

  it.each(['-1', '1.5', 'all'])('rejects BACKUP_KEEP=%s', (value) => {
    expect(() => loadConfig({ BACKUP_KEEP: value })).toThrow('Invalid BACKUP_KEEP');
  });
});
