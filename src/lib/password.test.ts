import { describe, expect, test } from 'vitest';
import { checkPassword, hashPassword } from './password';

describe('hashPassword', () => {
  test('returns a bcrypt hash distinct from the plaintext', async () => {
    const hash = await hashPassword('correct horse');

    expect(hash).not.toBe('correct horse');
    expect(hash).toMatch(/^\$2[aby]\$/);
  });

  test('produces different hashes for the same password (random salt)', async () => {
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'));
  });
});

describe('checkPassword', () => {
  test('accepts the correct password', async () => {
    const hash = await hashPassword('correct horse');

    expect(await checkPassword('correct horse', hash)).toBe(true);
  });

  test('rejects the wrong password', async () => {
    const hash = await hashPassword('correct horse');

    expect(await checkPassword('wrong horse', hash)).toBe(false);
  });
});
