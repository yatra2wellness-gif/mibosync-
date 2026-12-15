import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../services/password';

describe('Password Hashing (salted scrypt)', () => {
  it('generates unique salted hashes and verifies correctly', () => {
    const h1 = hashPassword('MiboSync#2026');
    const h2 = hashPassword('MiboSync#2026');

    expect(h1).not.toBe(h2);
    expect(h1.startsWith('scrypt:')).toBe(true);
    expect(verifyPassword('MiboSync#2026', h1)).toBe(true);
    expect(verifyPassword('MiboSync#2026', h2)).toBe(true);
    expect(verifyPassword('wrong-password', h1)).toBe(false);
  });
});
