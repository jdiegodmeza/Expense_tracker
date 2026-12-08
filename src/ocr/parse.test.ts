import { describe, expect, it } from 'vitest';
import { parseOcrText } from './parse';

const TODAY = '2026-12-08';

describe('lectura de capturas y boletas', () => {
  it('captura de Yape enviado', () => {
    const r = parseOcrText(`¡Yapeaste!
S/ 25
JUAN PEREZ G.
07 dic. 2026 | 10:30 p.m.
DATOS DE LA TRANSACCIÓN
Nro. de celular *** *** 123
Código de seguridad 123
Nro. de operación 01234567`, TODAY);
    expect(r).toMatchObject({ amount: 2500, date: '2026-12-07', time: '22:30', counterparty: 'Juan Perez G.', method: 'yape', type: 'gasto' });
  });

  it('Yape recibido es ingreso', () => {
    const r = parseOcrText(`¡Te yapearon!\nS/ 40.50\nMaria Lopez\n05 dic. 2026 - 08:15 am`, TODAY);
    expect(r).toMatchObject({ amount: 4050, type: 'ingreso', counterparty: 'Maria Lopez', time: '08:15' });
  });

  it('constancia de transferencia bancaria', () => {
    const r = parseOcrText(`Constancia de Transferencia
Operación exitosa
Monto transferido
S/ 1,250.00
Comisión S/ 0.00
Destino
Ramirez Torres Carlos
Fecha y hora
06/12/2026 14:22`, TODAY);
    expect(r).toMatchObject({ amount: 125000, date: '2026-12-06', time: '14:22', counterparty: 'Ramirez Torres Carlos', method: 'transferencia' });
  });

  it('boleta de supermercado con subtotal e IGV', () => {
    const r = parseOcrText(`HIPERMERCADOS TOTTUS S.A.
RUC 20508565934
BOLETA DE VENTA ELECTRONICA B123-0004567
FECHA: 04/12/2026 HORA: 19:05:33
LECHE GLORIA 6.90
PAN FRANCES 4.50
OP. GRAVADA 38.90
IGV 7.00
TOTAL S/ 45.90
EFECTIVO S/ 50.00
VUELTO S/ 4.10`, TODAY);
    expect(r).toMatchObject({ amount: 4590, date: '2026-12-04', time: '19:05', counterparty: 'Hipermercados Tottus S.A.' });
  });

  it('lecturas imperfectas del símbolo y formato 1.234,50', () => {
    expect(parseOcrText('TOTAL A PAGAR SI 1.234,50', TODAY).amount).toBe(123450);
    expect(parseOcrText('Monto\n89.90', TODAY).amount).toBe(8990);
  });

  it('fecha sin año en el futuro se toma del año anterior', () => {
    expect(parseOcrText('Pagaste\n20 dic 08:00', TODAY).date).toBe('2025-12-20');
    expect(parseOcrText('7 de diciembre de 2026', TODAY).date).toBe('2026-12-07');
  });
});

it('nombres en mayúsculas se vuelven legibles', () => {
  expect(parseOcrText('Para: JOSE DE LA CRUZ SAC', TODAY).counterparty).toBe('Jose De La Cruz SAC');
});
