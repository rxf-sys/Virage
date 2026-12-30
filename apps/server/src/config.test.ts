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

  it('copies backups to a second folder only when there is one', () => {
    expect(loadConfig({ BACKUP_COPY_DIR: '/mnt/nas' }).backupCopyDir).toBe(path.resolve('/mnt/nas'));
    expect(loadConfig({ BACKUP_COPY_DIR: '' }).backupCopyDir).toBeUndefined();
    expect(() => loadConfig({ DATA_DIR: '/data', BACKUP_COPY_DIR: '/data/backups/' })).toThrow('BACKUP_COPY_DIR');
  });

  it.each(['-1', '1.5', 'all'])('rejects BACKUP_KEEP=%s', (value) => {
    expect(() => loadConfig({ BACKUP_KEEP: value })).toThrow('Invalid BACKUP_KEEP');
  });

  it('turns on reading receipts with a key and a model', () => {
    expect(loadConfig({ ANTHROPIC_API_KEY: '', ANTHROPIC_MODEL: '' }).claude).toBeUndefined();
    expect(loadConfig({ ANTHROPIC_API_KEY: 'key', ANTHROPIC_MODEL: 'some-model' }).claude).toEqual({ apiKey: 'key', model: 'some-model' });
    expect(() => loadConfig({ ANTHROPIC_API_KEY: 'key' })).toThrow('ANTHROPIC_MODEL');
  });

  it('takes the address of the app as origin', () => {
    expect(loadConfig({ APP_ORIGIN: 'https://virage.example.ts.net/' }).appOrigin).toBe('https://virage.example.ts.net');
    expect(loadConfig({ APP_ORIGIN: 'http://localhost:3000' }).appOrigin).toBe('http://localhost:3000');
    expect(loadConfig({ APP_ORIGIN: '' }).appOrigin).toBeUndefined();
  });

  it.each(['virage.ts.net', 'http://virage.ts.net', 'https://192.168.1.20', 'https://virage.ts.net/app', 'ftp://virage.ts.net'])(
    'rejects APP_ORIGIN=%s, where passkeys would not work',
    (value) => {
      expect(() => loadConfig({ APP_ORIGIN: value })).toThrow('Invalid APP_ORIGIN');
    },
  );

  it('splits the list of allowed hosts', () => {
    expect(loadConfig({ ALLOWED_HOSTS: 'Garage.example, cars.example' }).allowedHosts).toEqual(['garage.example', 'cars.example']);
    expect(loadConfig({}).allowedHosts).toEqual([]);
  });
});
