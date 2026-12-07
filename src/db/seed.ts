import type { Category } from './types';

// Categorías por defecto. Los ids son fijos para que los datos de ejemplo
// y los respaldos sean predecibles. Todo se puede editar en Ajustes > Categorías.

type Def = [id: string, icon: string, name: string, subs: string[]];

const GASTOS: Def[] = [
  ['alimentacion', '🛒', 'Alimentación', ['Mercado', 'Supermercado']],
  ['comida-fuera', '🍔', 'Comida fuera / delivery', ['Restaurante', 'Delivery', 'Café y snacks']],
  ['transporte', '🚌', 'Transporte', ['Bus', 'Taxi', 'Apps de transporte']],
  ['vivienda', '🏠', 'Vivienda', ['Alquiler', 'Luz', 'Agua', 'Gas']],
  ['internet-celular', '📱', 'Internet y celular', ['Internet', 'Celular']],
  ['suscripciones', '📺', 'Suscripciones', []],
  ['salud', '💊', 'Salud y farmacia', ['Farmacia', 'Consultas', 'Seguro']],
  ['educacion', '📚', 'Educación y cursos', []],
  ['entretenimiento', '🎉', 'Entretenimiento y salidas', []],
  ['ropa', '👕', 'Ropa y compras', []],
  ['cuidado', '💈', 'Cuidado personal', []],
  ['regalos', '🎁', 'Regalos', []],
  ['familia', '👨‍👩‍👧', 'Familia / apoyo a otros', []],
  ['comisiones', '🏦', 'Comisiones bancarias', []],
  ['bowling', '🎳', 'Bowling', [
    'Fechas de liga', 'Mensualidad de entrenamiento', 'Federación (pago anual)',
    'Equipo (bolas, zapatos, guantes, maleta, mantenimiento)',
  ]],
  ['otros-gastos', '📦', 'Otros', []],
];

const INGRESOS: Def[] = [
  ['sueldo', '💼', 'Sueldo', []],
  ['grati-cts', '🎊', 'Gratificación / CTS', ['Gratificación', 'CTS']],
  ['freelance', '🧑‍💻', 'Trabajos extra / freelance', []],
  ['transf-recibidas', '📥', 'Transferencias recibidas', []],
  ['otros-ingresos', '💰', 'Otros ingresos', []],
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
