import { describe, expect, it } from 'vitest';
import { scoreReading } from './recognize';

describe('elegir la mejor lectura', () => {
  it('prefiere la que encontró el monto aunque tenga menos confianza', () => {
    expect(scoreReading({ amount: 1000 }, 40)).toBeGreaterThan(scoreReading({ date: '2026-12-01', counterparty: 'X' }, 95));
  });
  it('a igualdad de datos, gana la de mayor confianza', () => {
    expect(scoreReading({ amount: 1000 }, 80)).toBeGreaterThan(scoreReading({ amount: 1000 }, 50));
  });
});
