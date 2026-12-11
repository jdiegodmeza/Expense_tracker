import { CATEGORY_ICONS, CatIcon } from '../../components/Icon';
import { editBudget } from '../analytics/CategoryDetail';
import { formatMoney } from '../../domain/money';
import { useState } from 'react';
import { PageHeader, Segmented, Sheet } from '../../components/ui';
import { db, newId } from '../../db/db';
import type { Category } from '../../db/types';
import { useCategories } from '../../hooks';
import { BackLink } from './BackLink';

/** Ajustes > Categorías: agregar, renombrar, cambiar ícono y archivar (con subcategorías). */
export function CategoriesSettings() {
  const categories = useCategories();
  const [kind, setKind] = useState<Category['kind']>('gasto');
  const [open, setOpen] = useState<string | null>(null);
  const [picking, setPicking] = useState<Category | null>(null);
  if (!categories) return null;

  const mains = categories.filter((c) => c.kind === kind && !c.parentId);
  const subsOf = (id: string) => categories.filter((c) => c.parentId === id);

  const add = async (parentId: string | null) => {
    const name = prompt(parentId ? 'Nombre de la subcategoría' : 'Nombre de la categoría')?.trim();
    if (!name) return;
    const icon = parentId ? '' : 'etiqueta';
    const siblings = parentId ? subsOf(parentId) : mains;
    await db.categories.add({
      id: newId(), name, kind, parentId, icon, archived: false,
      order: Math.max(-1, ...siblings.map((s) => s.order)) + 1,
    });
    if (parentId) setOpen(parentId);
  };

  const rename = async (c: Category) => {
    const name = prompt('Nuevo nombre', c.name)?.trim();
    if (!name) return;
    await db.categories.update(c.id, { name });
  };

  const toggleArchive = (c: Category) => db.categories.update(c.id, { archived: !c.archived });

  return (
    <div className="page">
      <BackLink />
      <PageHeader title="Categorías" right={<button className="btn small primary" onClick={() => add(null)}>+ Nueva</button>} />
      <Segmented value={kind} onChange={setKind} options={[{ value: 'gasto', label: 'Gastos' }, { value: 'ingreso', label: 'Ingresos' }]} />
      <ul className="list card">
        {mains.map((c) => (
          <li key={c.id} className={`col ${c.archived ? 'archived' : ''}`}>
            <div className="row clickable" onClick={() => setOpen(open === c.id ? null : c.id)}>
              <span className="grow inline-ico cat-row"><CatIcon icon={c.icon} size={16} /> <strong>{c.name}</strong>{c.budget ? <span className="tag">Tope {formatMoney(c.budget)}</span> : null}{c.archived && <span className="tag gray">Archivada</span>}</span>
              <small className="muted">{subsOf(c.id).length} sub {open === c.id ? '▾' : '▸'}</small>
            </div>
            {open === c.id && (
              <div className="sub-block">
                <div className="row-actions">
                  <button className="link small" onClick={() => rename(c)}>Renombrar</button>
                  <button className="link small" onClick={() => setPicking(c)}>Cambiar ícono</button>
                  {c.kind === 'gasto' && <button className="link small" onClick={() => editBudget(c.id, c.name, c.budget)}>{c.budget ? 'Cambiar tope' : 'Poner tope'}</button>}
                  <button className="link small" onClick={() => toggleArchive(c)}>{c.archived ? 'Desarchivar' : 'Archivar'}</button>
                  <button className="link small" onClick={() => add(c.id)}>+ Subcategoría</button>
                </div>
                <ul>
                  {subsOf(c.id).map((s) => (
                    <li key={s.id} className={s.archived ? 'archived' : ''}>
                      <span className="grow">{s.name}</span>
                      <button className="link small" onClick={() => rename(s)}>Renombrar</button>
                      <button className="link small" onClick={() => toggleArchive(s)}>{s.archived ? 'Desarchivar' : 'Archivar'}</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="muted small">Las categorías no se eliminan para no dejar movimientos huérfanos: archívalas y dejarán de aparecer al registrar.</p>
      {picking && (
        <Sheet title={`Ícono de ${picking.name}`} onClose={() => setPicking(null)}>
          <div className="icon-grid">
            {Object.keys(CATEGORY_ICONS).map((key) => (
              <button key={key} type="button" aria-label={key} aria-pressed={picking.icon === key}
                className={picking.icon === key ? 'selected' : ''}
                onClick={async () => { await db.categories.update(picking.id, { icon: key }); setPicking(null); }}>
                <CatIcon icon={key} size={20} />
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
