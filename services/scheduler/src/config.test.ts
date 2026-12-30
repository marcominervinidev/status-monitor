import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config.js';

type Env = Record<string, string | undefined>;

const complete = {
  PORT: '3000',
  DATABASE_URL: 'postgres://monitor:s3cret@localhost:5432/monitor',
  REDIS_URL: 'redis://localhost:6379',
};
const required = ['PORT', 'DATABASE_URL', 'REDIS_URL'];
const numeric = ['PORT', 'RESULT_RETENTION_DAYS'];
const secrets = [
  ['DATABASE_URL', 'databaseUrl'],
] as const;

function failure(env: Env): string {
  try {
    loadConfig(env);
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError);
    return (error as Error).message;
  }
  throw new Error('loadConfig accepted an invalid environment');
}

describe('loadConfig', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'config-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function secretFile(content: string): Promise<string> {
    const path = join(dir, 'secret');
    await writeFile(path, content);
    return path;
  }

  it('reads a complete environment and applies the documented defaults', () => {
    expect(loadConfig(complete)).toMatchObject({
      port: 3000,
      databaseUrl: complete.DATABASE_URL,
      redisUrl: complete.REDIS_URL,
      logLevel: 'info',
      appVersion: 'dev',
    });
  });

  it('takes LOG_LEVEL and APP_VERSION from the environment', () => {
    expect(loadConfig({ ...complete, LOG_LEVEL: 'debug', APP_VERSION: '1.2.3' })).toMatchObject({
      logLevel: 'debug',
      appVersion: '1.2.3',
    });
  });

  it.each(required)('names %s when it is missing or empty', (name) => {
    expect(failure({ ...complete, [name]: undefined })).toContain(name);
    expect(failure({ ...complete, [name]: '' })).toContain(name);
  });

  it.each(
    numeric.flatMap((name) => ['abc', '0', '-1', '1.5'].map((value) => ({ name, value }))),
  )('rejects $name=$value and names the variable', ({ name, value }) => {
    expect(failure({ ...complete, [name]: value })).toContain(name);
  });

  it('rejects a PORT beyond 65535', () => {
    expect(failure({ ...complete, PORT: '65536' })).toContain('PORT');
  });

  describe.each(secrets)('secret %s', (name, field) => {
    const value = 'https://user:s3cret@example.test/path';

    it.each([
      ['no line break', ''],
      ['a line break', '\n'],
      ['a Windows line break', '\r\n'],
    ])('can be read from a file ending with %s', async (_case, ending) => {
      const path = await secretFile(value + ending);

      expect(loadConfig({ ...complete, [name]: undefined, [`${name}_FILE`]: path })).toMatchObject({
        [field]: value,
      });
    });

    it('names the variable when the file does not exist', () => {
      const env = { ...complete, [name]: undefined, [`${name}_FILE`]: join(dir, 'missing') };

      expect(failure(env)).toContain(`${name}_FILE`);
    });

    it('names the variable when the file is empty', async () => {
      const env = { ...complete, [name]: undefined, [`${name}_FILE`]: await secretFile('\n') };

      expect(failure(env)).toContain(name);
    });

    it('rejects the variable together with its file variant, without showing the value', async () => {
      const env = { ...complete, [name]: value, [`${name}_FILE`]: await secretFile(value) };
      const message = failure(env);

      expect(message).toContain(`${name}_FILE`);
      expect(message).not.toContain('s3cret');
    });
  });

  it.each([
    [undefined, 30],
    ['', 30],
    ['1', 1],
    ['7', 7],
    ['3650', 3650],
  ])('RESULT_RETENTION_DAYS=%s keeps results for %i days', (value, expected) => {
    expect(loadConfig({ ...complete, RESULT_RETENTION_DAYS: value })).toMatchObject({
      retentionDays: expected,
    });
  });

  it('rejects a RESULT_RETENTION_DAYS beyond 3650', () => {
    expect(failure({ ...complete, RESULT_RETENTION_DAYS: '3651' })).toContain(
      'RESULT_RETENTION_DAYS',
    );
  });
});
