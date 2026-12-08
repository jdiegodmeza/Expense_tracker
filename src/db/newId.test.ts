import { afterEach, describe, expect, it, vi } from 'vitest';
import { newId } from './db';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('newId', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('usa crypto.randomUUID cuando existe', () => {
    expect(newId()).toMatch(UUID_V4);
  });

  it('genera UUID v4 sin crypto.randomUUID (http en la red local)', () => {
    const real = globalThis.crypto;
    // Simula un contexto no seguro: solo getRandomValues disponible.
    vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) });
    const ids = new Set(Array.from({ length: 500 }, newId));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(id).toMatch(UUID_V4);
  });
});
