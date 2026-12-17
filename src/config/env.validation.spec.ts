import { validateEnv } from './env.validation.js';

describe('validateEnv', () => {
  // What .env gives us: every value is a string.
  const env = {
    NODE_ENV: 'dev',
    DB_HOST: 'localhost',
    DB_PORT: '5432',
    DB_USER: 'postgres',
    DB_PASS: 'postgres',
    DB_NAME: 'mydb',
    DB_SSL: 'true',
    JWT_SECRET: 'secret',
  };

  it('turns numbers into numbers and fills in defaults', () => {
    expect(validateEnv(env)).toMatchObject({ DB_PORT: 5432, PORT: 3000, JWT_EXPIRES_IN: 3600 });
  });

  it.each([
    ['NODE_ENV', 'production'],
    ['DB_PORT', 'abc'],
    ['JWT_SECRET', ''],
    ['JWT_EXPIRES_IN', '30'],        
    ['DB_SSL', 'yes'],
  ])('rejects %s=%j', (key, value) => {
    expect(() => validateEnv({ ...env, [key]: value })).toThrow(key);
  });

  it('rejects a missing setting', () => {
    const { JWT_SECRET: _, ...rest } = env;
    expect(() => validateEnv(rest)).toThrow('JWT_SECRET');
  });
});
