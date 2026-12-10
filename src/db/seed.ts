import type { Category } from './types';

// Categorías por defecto. Los ids son fijos para que los datos de ejemplo
// y los respaldos sean predecibles. Todo se puede editar en Ajustes > Categorías.

type Def = [id: string, icon: string, name: string, subs: string[]];

const GASTOS: Def[] = [
  ['alimentacion', 'carrito', 'Alimentación', ['Mercado', 'Supermercado']],
  ['comida-fuera', 'cubiertos', 'Comida fuera / delivery', ['Restaurante', 'Delivery', 'Café y snacks']],
  ['transporte', 'bus', 'Transporte', ['Bus', 'Taxi', 'Apps de transporte']],
  ['vivienda', 'casa', 'Vivienda', ['Alquiler', 'Luz', 'Agua', 'Gas']],
  ['internet-celular', 'celular', 'Internet y celular', ['Internet', 'Celular']],
  ['suscripciones', 'tv', 'Suscripciones', []],
  ['salud', 'pastilla', 'Salud y farmacia', ['Farmacia', 'Consultas', 'Seguro']],
  ['educacion', 'libro', 'Educación y cursos', []],
  ['entretenimiento', 'fiesta', 'Entretenimiento y salidas', []],
  ['ropa', 'polo', 'Ropa y compras', []],
  ['cuidado', 'tijeras', 'Cuidado personal', []],
  ['regalos', 'regalo', 'Regalos', []],
  ['familia', 'familia', 'Familia / apoyo a otros', []],
  ['comisiones', 'banco', 'Comisiones bancarias', []],
  ['bowling', 'bowling', 'Bowling', [
    'Fechas de liga', 'Mensualidad de entrenamiento', 'Federación (pago anual)',
    'Equipo (bolas, zapatos, guantes, maleta, mantenimiento)',
  ]],
  ['otros-gastos', 'caja', 'Otros', []],
];

const INGRESOS: Def[] = [
  ['sueldo', 'maletin', 'Sueldo', []],
  ['grati-cts', 'fiesta', 'Gratificación / CTS', ['Gratificación', 'CTS']],
  ['freelance', 'laptop', 'Trabajos extra / freelance', []],
  ['transf-recibidas', 'recibido', 'Transferencias recibidas', []],
  ['otros-ingresos', 'monedas', 'Otros ingresos', []],
];

function slug(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
}

export function defaultCategories(): Category[] {
  const out: Category[] = [];
  const add = (defs: Def[], kind: Category['kind']) => {
    defs.forEach(([id, icon, name, subs], i) => {
      out.push({ id, name, kind, parentId: null, icon, archived: false, order: i });
      subs.forEach((s, j) => out.push({
        id: `${id}--${slug(s)}`, name: s, kind, parentId: id, icon: '', archived: false, order: j,
      }));
    });
  };
  add(GASTOS, 'gasto');
  add(INGRESOS, 'ingreso');
  return out;
}
