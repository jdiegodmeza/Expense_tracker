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
    expect(r).toMatchObject({ amount: 4590, date: '2026-12-04', time: '19:05', counterparty: 'Hipermercados Tottus' });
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
  expect(parseOcrText('Para: JOSE DE LA CRUZ SAC', TODAY).counterparty).toBe('Jose De La Cruz');
});

describe('vouchers de tarjeta (POS)', () => {
  it('voucher Niubiz con importe, débito y fecha de 2 dígitos', () => {
    const r = parseOcrText(`NIUBIZ
TOTTUS MIRAFLORES
AV. JOSE LARCO 1234 MIRAFLORES
RUC: 20508565934
TERMINAL: 12345678 COMERCIO: 098765432
VISA DEBITO
************1234
VENTA
FECHA: 07/12/26 HORA: 14:32:10
REF: 000123 LOTE: 0045
AUTORIZACION: 654321
IMPORTE S/ 45.90
NO REQUIERE FIRMA`, TODAY);
    expect(r).toMatchObject({
      amount: 4590, date: '2026-12-07', time: '14:32', counterparty: 'Tottus Miraflores',
      method: 'debito', type: 'gasto', kind: 'voucher',
    });
    expect(r.warning).toBeUndefined();
  });

  it('voucher Izipay con propina: toma el TOTAL, no el monto sin propina', () => {
    const r = parseOcrText(`izipay
RESTAURANTE EL PUNTO AZUL
SAN ISIDRO - LIMA
MASTERCARD
XXXX XXXX XXXX 9876
COMPRA
07-DIC-2026 21:05
MONTO: S/ 120.00
PROPINA: S/ 12.00
TOTAL: S/ 132.00`, TODAY);
    expect(r).toMatchObject({ amount: 13200, date: '2026-12-07', time: '21:05', counterparty: 'Restaurante El Punto Azul', method: 'debito', kind: 'voucher' });
  });

  it('montos en PEN y anulaciones avisan', () => {
    const r = parseOcrText(`VISANET\nFARMACIA UNIVERSAL\nANULACION\nFECHA 05/12/2026 10:10\nTOTAL PEN 25.50`, TODAY);
    expect(r).toMatchObject({ amount: 2550, counterparty: 'Farmacia Universal', kind: 'voucher' });
    expect(r.warning).toMatch(/anulaci/i);
  });

  it('devolución con tarjeta es ingreso', () => {
    const r = parseOcrText(`NIUBIZ\nSAGA FALABELLA\nDEVOLUCION\n06/12/2026 16:00\nIMPORTE S/ 89.90`, TODAY);
    expect(r).toMatchObject({ amount: 8990, type: 'ingreso', counterparty: 'Saga Falabella' });
  });
});

it('una constancia de transferencia con "Referencia:" no se confunde con voucher', () => {
  const r = parseOcrText('Constancia de transferencia\nMonto transferido\nS/ 300.00\nReferencia: 998877\nDestino\nAna Torres', TODAY);
  expect(r).toMatchObject({ kind: 'transferencia', method: 'transferencia', amount: 30000 });
});

describe('voucher de tarjeta de crédito', () => {
  it('detecta el método tarjeta de crédito', () => {
    const r = parseOcrText(`NIUBIZ\nRESTAURANTE EL FARO\nVISA CREDITO\n**** **** **** 1234\nFECHA 05/12/26 HORA 20:15\nIMPORTE S/ 86.50\nAPROBADO`);
    expect(r).toMatchObject({ kind: 'voucher', method: 'credito', amount: 8650 });
    expect(r.warning).toBeUndefined();
  });
});

describe('boletas reales', () => {
  // Texto que Tesseract leyó de una foto real de boleta (cafetería en Surco), con sus errores de lectura.
  const RAW = `CABINA LIMA SU
V. La Encalada 398, Sureo
Sucursa) Punto de Venta - 2060627 1906
LA ENCALADA 398, SURCO
Uc: 20606271906
BOLETA DE VENTA ELECTRÓNICA:
BX01-00061139
Cuenta: Mesa: M3
Fecha: 2026-12-10 Hora: 20:50
Cajero: Persona Ejemplo
oa LS TTUDUC TOS E
Cold brew 1 Un x 15.00
S/15.00
Jugo Tropical 1 Un x 19.00
Nota: HELADO
3/19.00
Cinnamon Rol] 1 Un x 12.00
$/12.00
k á 70% cacao 1 Un x 16.50
Keke de plátano 5/16/50
OP. GRAVADAS 5150.55
I.6.V 9
IMPORTE TOTAL 5/62.50
SON: SESENTA Y DOS CON 50/100 E
Tarjeta ;`;

  it('toma el comercio de la cabecera, no un producto', () => {
    const r = parseOcrText(RAW, '2026-12-11');
    expect(r).toMatchObject({ amount: 6250, date: '2026-12-10', time: '20:50', kind: 'boleta', counterparty: 'Cabina Lima' });
  });

  it('quita la razón social S.A.C. del nombre', () => {
    expect(parseOcrText('HIPERMERCADOS TOTTUS S.A.\nRUC 20508565934\nBOLETA DE VENTA\nTOTAL S/ 45.90', '2026-12-11').counterparty)
      .toBe('Hipermercados Tottus');
  });
});

describe('capturas reales de Yape y banca móvil', () => {
  // Texto que Tesseract leyó de capturas reales (con la barra de estado y la publicidad incluidas).
  it('Yape a Plin: hora de la operación (no la del celular) y nombre bajo el monto', () => {
    const r = parseOcrText(`4:19 e -- EN Fe ull = 60 4
NE VA X
EEN ES
/ ea ol - NE
$u JOSÉ
ya | Tem CNO
| - MA
; x N 7 y .
+» E
NN
¡Yapeaste! S Compartir
6.65
Carlos Andres Ruiz Soto
E 19 nov. 2026 | (5 04:18 p. m.
DATOS DE LA TRANSACCIÓN
Nro. de celular Fk xxx 000
Destino Plin
Nro. de operacion 10000001
Más en Yape (20)
4 a
— e
. NEL SIX PACK
% RELAX A CORONITA
. A A LITTLE MM . MESE
> ws ASOLO
a 5/ 14.90
*Aplican TyC. Solo para mayores de 18. *
TOMAR BEBIDAS ALCOHOLICAS EN EXCESO ES DANINO`, '2026-12-11');
    expect(r).toMatchObject({ amount: 665, date: '2026-11-19', time: '16:18', kind: 'yape', method: 'yape', type: 'gasto', counterparty: 'Carlos Andres Ruiz Soto' });
  });

  it('Yape a Yape con mensaje', () => {
    const r = parseOcrText(`BN all = E

OUNONES

¡Yapeaste! S Compartir

s/13

Ana Lopez*
9 16 nov. 2026 | () 08:56 p. M.

= lunes

-
CÓDIGO DE SEGURIDAD Y

DATOS DE LA TRANSACCIÓN

Nro. de celular XXX 4% 000
Destino Yape
Nro. de operación 10000002

Más en Yape CE9

y yapea en un 2x3
en apps y webs`, '2026-12-11');
    expect(r).toMatchObject({ amount: 1300, date: '2026-11-16', time: '20:56', kind: 'yape', counterparty: 'Ana Lopez' });
  });

  it('pago de servicio en la app del banco: no es voucher y toma "Pagado a"', () => {
    const r = parseOcrText(`Q 3 N ME si

¡Pago de servicio exitoso!

5/ 1,200.00

Lunes, 16 Noviembre 2026 - 02:56 p.m.

4 Descargar «< Compartir
Titular Persona Ejemplo Prueba...
Pagado a Pagoefectivo
Pagoefectivo Soles
400000000
Desde Ahorro Soles
**** 0000
Número de operación 10000003

Cuida tu dinero ante robos

Asegura tus tarjetas desde S/ 2 >
0.20 al día

Realizar otro pago

Ir al inicio`, '2026-12-11');
    expect(r).toMatchObject({ amount: 120000, date: '2026-11-16', time: '14:56', kind: 'transferencia', method: 'transferencia', counterparty: 'Pagoefectivo' });
  });
});

describe('consumos con tarjeta en la app del banco y mensaje de Yape', () => {
  // Texto leído de capturas reales (números de operación y nombres reemplazados por ficticios).
  it('detalle de movimiento: comercio sin prefijo de pasarela, débito y sin la hora de la barra de estado', () => {
    const r = parseOcrText(`11:24 © --- Te all = E
€ Detalle de Movimiento X

IZI*CABINA LIMA SA

Monto enviado

5/ 69.50

Jueves, 10 diciembre 2026

$ Descargar «< Compartir

Número de operación 1000004

O Para ver más detalles de esta operación ingresa desde

la opción Ver más en el listado de movimientos`, '2026-12-11');
    expect(r).toMatchObject({ amount: 6950, date: '2026-12-10', kind: 'movimiento', method: 'debito', type: 'gasto', counterparty: 'Cabina Lima' });
    expect(r.time).toBeUndefined();
  });

  it('detalle de movimiento: Uber', () => {
    const r = parseOcrText(`11:25 Y -- We all = ED
€ — Detalle de Movimiento X

DLC*UBER RIDES

Monto enviado

S/ 27.60

Jueves, 10 diciembre 2026

4 Descargar o Compartir

Número de operación 1000005

O Para ver más detalles de esta operación ingresa desde

la opción Ver más en el listado de movimientos`, '2026-12-11');
    expect(r).toMatchObject({ amount: 2760, date: '2026-12-10', method: 'debito', counterparty: 'Uber Rides' });
    expect(r.time).toBeUndefined();
  });

  it('Yape: el mensaje del yapeo pasa a la nota', () => {
    const r = parseOcrText(`¡Yapeaste! S Compartir

S/13

Ana Lopez*
B 10 dic. 2026 | O 02:56 p. m.

) =| menu jueves

CÓDIGO DE SEGURIDAD Y 1 2 3

DATOS DE LA TRANSACCIÓN

Nro. de celular Xx 000
Destino Yape

Nro. de operación 10000006`, '2026-12-11');
    expect(r).toMatchObject({ amount: 1300, date: '2026-12-10', time: '14:56', counterparty: 'Ana Lopez', note: 'menu jueves' });
  });
});

describe('boleta Tambo (foto girada, pagada con tarjeta de crédito)', () => {
  // Texto real leído tras enderezar la foto; datos personales reemplazados por ficticios.
  const text = `TAMBO +

TIENDAS TAMBO S.A.G.
AV. JAVIER PRADO ESTE NAC 0 INT. 1201-URB. RIVES
AU. El DERBY ENA cock ME" Sh - LIMA - SANT LAGO, DE ued
— UA 20563529300 & |’
BOLETA DE VENTA ELECTRÓNICA
bal — BDC3-00000000
Tienda 323 Caja registradora: 3
Fane: 10/12/26 Hora: 17:26
Vendedor ; PERSONA EJEMPLO
Cliente: Clientes Varios
Doc.: 00000001
Artículo Centidsd — Precio — Importe
EOSEOSA INCA KOLA ZERO AZUCAR X 600 AL A ro
CHOCOLATE LA IBERICA FONDY SIN AZÓCAR BARRA X 50 GR
1007535 1 Unis 11.49 11.49
0? GRAVADAS 12.95
OP INAFECTAS 0.00
TOTAL. DCTO 0.00
IGV 18% 2.33
TOTAL A PAGAR 15.28
EN Redondeo 0.00
Tarjeta de crédito — *x*K0000 15.28
Aut.: 000000 lipo: Venta Hora: 17:26
son: QUINCE Y 28/100 SOE. a 3 00
Cambio $ UN.

or — Gracias por comprar en TAMBO`;
  it('detecta monto, fecha, hora, comercio y crédito', () => {
    expect(parseOcrText(text)).toMatchObject({
      amount: 1528, date: '2026-12-10', time: '17:26', kind: 'boleta', method: 'credito', type: 'gasto', counterparty: 'Tambo',
    });
  });
});

// Capturas reales (dic. 2026); nombres de personas y números de operación reemplazados por ficticios.
describe('capturas reales: BCP y Yape', () => {
  const TODAY = '2026-12-14';
  it('consumo BCP a Plin: quita "YC-PLIN-" del nombre', () => {
    const t = `11:47 e -- BN all =: E:\n€ Detalle de Movimiento X\n\nYC-PLIN-Maria Lop\n\nMonto enviado\n\nS/ 33.90\n\nLunes, 14 diciembre 2026\n\n4 Descargar o Compartir\n\nNúmero de operación 0000001`;
    expect(parseOcrText(t, TODAY)).toMatchObject({ amount: 3390, date: '2026-12-14', counterparty: 'Maria Lop', kind: 'movimiento' });
  });
  it('consumo BCP: "S/ 790" sin punto es S/ 7.90', () => {
    const t = `11:43 © --- YN Tall = ED\n\n€ Detalle de Movimiento Xx\n\nDLC*UBER RIDES\n\nMonto enviado\n\nS/ 790\n\nDomingo, 13 diciembre 2026\n\n4 Descargar « Compartir\n\nNúmero de operación 0000002`;
    expect(parseOcrText(t, TODAY)).toMatchObject({ amount: 790, counterparty: 'Uber Rides', method: 'debito' });
  });
  it('Yape a Plin: monto leído como "s10" y nombre antes de la fecha', () => {
    const t = `6:31 € --\n\n¡Yapeaste!\n\ns10\n\n\\¢ Vo ~~\nBN Fe all Z Y\n\nX\n\nJOSE\nOUNONES\n\n«5 Compartir\n\nAna Lucia Ramos Vega\n\nE 11 dic. 2026 | () 06:06 p. m.\n\nDATOS DE LA TRANSACCIÓN\n\nNro. de celular\nDestino\n\nNro. de operación\n\n<¢ Nuevo Yapeo\n\nXXX XXX 000\nPlin\n0000003`;
    expect(parseOcrText(t, TODAY)).toMatchObject({ amount: 1000, date: '2026-12-11', time: '18:06', counterparty: 'Ana Lucia Ramos Vega', method: 'yape', type: 'gasto' });
  });
  it('¡Te Yapearon! desde Plin: ingreso y sin el prefijo "Plin -"', () => {
    const t = `6:30 e -: BN TE ull = (10\n\n— FRANCISCO\n\ne E RS BOLOGNESI\n\n¡Te Yapearon! E Compartir\n\nS/4.30\n\nPlin - Carla Beatriz Soto Ruiz\nB 13 dic. 2026 | ® 12:56 a. m.\n\nDATOS DE LA TRANSACCIÓN\n\nDestino Yape\n\nNro. de operación 0000004`;
    expect(parseOcrText(t, TODAY)).toMatchObject({ amount: 430, date: '2026-12-13', time: '00:56', counterparty: 'Carla Beatriz Soto Ruiz', type: 'ingreso' });
  });
});
