import { describe, expect, it } from 'vitest';
import { hashPin, isValidPin, sha256, verifyPin } from './pin';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

describe('sha256', () => {
  it('coincide con los valores de referencia', () => {
    // Hashes calculados con una implementación estándar (Python hashlib).
    const cases: [string, string][] = [
      ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
      ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
      ['a'.repeat(55), '9f4390f8d30c2dd92ec9f095b65e2b9ae9b0a925a5258e241c9f1e910f734318'],
      ['a'.repeat(56), 'b35439a4ac6f0948b6d6f9e3c6af0f5f590ce20f1bde7090ef7970686ec6738a'],
      ['a'.repeat(64), 'ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb'],
      ['ñandú 💸'.repeat(20), '8daebc9ad3c92cb4ce994bc972e611cc6ed95183b475d2016e329b9fb5f96ea9'],
    ];
    for (const [s, h] of cases) expect(hex(sha256(new TextEncoder().encode(s)))).toBe(h);
  });
});

describe('PIN', () => {
  it('verifica el PIN correcto y rechaza otros', () => {
    const salt = '00112233445566778899aabbccddeeff';
    const h = hashPin('1234', salt);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain('1234');
    expect(verifyPin('1234', h, salt)).toBe(true);
    expect(verifyPin('1235', h, salt)).toBe(false);
    expect(verifyPin('1234', h, 'otra-sal')).toBe(false);
    expect(verifyPin('1234', undefined, salt)).toBe(false);
  });
  it('acepta solo 4 dígitos', () => {
    expect(isValidPin('0000')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('12a4')).toBe(false);
    expect(isValidPin('12345')).toBe(false);
  });
});
