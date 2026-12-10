import { useState } from 'react';
import { Field, MoneyInput, Segmented, Sheet } from '../../components/ui';
import { db, newId } from '../../db/db';
import type { Wish } from '../../db/types';

export const PRIORITY_LABEL: Record<Wish['priority'], string> = { alta: 'Alta', media: 'Media', baja: 'Baja' };

/** Crear o editar un deseo. */
export function WishForm({ wish, onClose }: { wish?: Wish; onClose: () => void }) {
  const [item, setItem] = useState(wish?.item ?? '');
  const [price, setPrice] = useState<number | null>(wish?.estPrice ?? null);
  const [priority, setPriority] = useState<Wish['priority']>(wish?.priority ?? 'media');
  const [url, setUrl] = useState(wish?.url ?? '');
  const [note, setNote] = useState(wish?.note ?? '');
  const [error, setError] = useState('');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item.trim()) return setError('¿Qué quieres comprar?');
    if (!price || price <= 0) return setError('Indica un precio estimado.');
    let link = url.trim();
    if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`;
    await db.wishes.put({
      id: wish?.id ?? newId(),
      item: item.trim(),
      estPrice: price,
      priority,
      url: link || undefined,
      note: note.trim(),
      goalId: wish?.goalId,
      status: wish?.status ?? 'pendiente',
      txId: wish?.txId,
      createdAt: wish?.createdAt ?? Date.now(),
    });
    onClose();
  };

  return (
    <Sheet title={wish ? 'Editar deseo' : 'Nuevo deseo'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label="Artículo">
          <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Ej. Bola Storm Phaze" autoFocus={!wish} />
        </Field>
        <Field label="Precio estimado">
          <MoneyInput value={price} onChange={setPrice} />
        </Field>
        <Field label="Prioridad" group>
          <Segmented value={priority} onChange={setPriority} options={[
            { value: 'alta', label: 'Alta' }, { value: 'media', label: 'Media' }, { value: 'baja', label: 'Baja' },
          ]} />
        </Field>
        <Field label="Enlace (opcional)">
          <input type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        </Field>
        <Field label="Nota (opcional)">
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn primary">Guardar</button>
        </div>
      </form>
    </Sheet>
  );
}
