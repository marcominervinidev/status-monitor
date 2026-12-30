import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.ts';

describe('loadConfig', () => {
  it('needs only PORT', () => {
    expect(loadConfig({ PORT: '4000' })).toEqual({ port: 4000, logLevel: 'info' });
  });

  it.each([undefined, '', 'abc', '0', '1.5', '65536'])('names PORT when it is %j', (PORT) => {
    expect(() => loadConfig({ PORT })).toThrow('PORT');
  });

  it('names LOG_LEVEL when it is unknown', () => {
    expect(() => loadConfig({ PORT: '4000', LOG_LEVEL: 'loud' })).toThrow('LOG_LEVEL');
  });
});
