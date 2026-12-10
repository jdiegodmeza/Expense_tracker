import { useState } from 'react';
import { Field, Money, MoneyInput, Sheet } from '../../components/ui';
import { db, newId } from '../../db/db';
import type { Goal } from '../../db/types';
import { formatMoney } from '../../domain/money';

/** Crear o editar una meta. `maxAlloc` = lo máximo que se le puede asignar (lo ahorrado sin asignar + lo que ya tiene). */
export function GoalForm({ goal, maxAlloc, initial, onClose, onSaved }: {
  goal?: Goal;
  maxAlloc: number;
  initial?: Partial<Goal>;
  onClose: () => void;
  onSaved?: (g: Goal) => void;
}) {
  const [name, setName] = useState(goal?.name ?? initial?.name ?? '');
  const [target, setTarget] = useState<number | null>(goal?.target ?? initial?.target ?? null);
  const [dueDate, setDueDate] = useState(goal?.dueDate ?? '');
  const [allocated, setAllocated] = useState<number | null>(goal?.allocated ?? 0);
  const [error, setError] = useState('');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Ponle un nombre a la meta.');
    if (!target || target <= 0) return setError('Indica el monto objetivo.');
    const alloc = allocated ?? 0;
    if (alloc < 0) return setError('El monto asignado no puede ser negativo.');
    if (alloc > maxAlloc) return setError(`Solo puedes asignar hasta ${formatMoney(maxAlloc)} (lo ahorrado que no está en otras metas).`);
    const g: Goal = {
      id: goal?.id ?? newId(),
      name: name.trim(),
      target,
      dueDate: dueDate || undefined,
      allocated: alloc,
      wishId: goal?.wishId ?? initial?.wishId,
      closed: goal?.closed ?? false,
      createdAt: goal?.createdAt ?? Date.now(),
    };
    await db.goals.put(g);
    onSaved?.(g);
    onClose();
  };

  return (
    <Sheet title={goal ? 'Editar meta' : 'Nueva meta'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <Field label="Nombre">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Bola nueva, Viaje a Cusco" autoFocus={!goal} />
        </Field>
        <div className="row2">
          <Field label="Monto objetivo">
            <MoneyInput value={target} onChange={setTarget} />
          </Field>
          <Field label="Fecha objetivo (opcional)">
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Monto asignado" hint={<>Puedes asignar hasta <Money cents={maxAlloc} />.</>}>
          <MoneyInput value={allocated} onChange={setAllocated} />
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

/** Cambiar cuánto de lo ahorrado está asignado a una meta. */
export function AllocateSheet({ goal, maxAlloc, onClose }: { goal: Goal; maxAlloc: number; onClose: () => void }) {
  const [value, setValue] = useState<number | null>(goal.allocated);
  const remaining = Math.max(0, goal.target - goal.allocated);
  const v = value ?? 0;
  const invalid = v < 0 || v > maxAlloc;

  const set = (n: number) => setValue(Math.max(0, Math.min(maxAlloc, n)));
  const save = async () => {
    if (invalid) return;
    await db.goals.update(goal.id, { allocated: v });
    onClose();
  };

  return (
    <Sheet title={`Asignar · ${goal.name}`} onClose={onClose}>
      <div className="form">
        <p className="muted small">
          Asignar no mueve dinero: reserva una parte de tu saldo de ahorro para esta meta.
          Puedes asignar hasta <Money cents={maxAlloc} />.
        </p>
        <Field label="Monto asignado a esta meta">
          <MoneyInput value={value} onChange={setValue} autoFocus />
        </Field>
        <div className="chips">
          <button type="button" className="chip" onClick={() => set(v + 5000)}>+ S/ 50</button>
          <button type="button" className="chip" onClick={() => set(v + 10000)}>+ S/ 100</button>
          <button type="button" className="chip" onClick={() => set(v + 50000)}>+ S/ 500</button>
          {remaining > 0 && <button type="button" className="chip" onClick={() => set(goal.allocated + remaining)}>Completar meta</button>}
          <button type="button" className="chip" onClick={() => set(0)}>Liberar todo</button>
        </div>
        {invalid && <p className="error">El monto debe estar entre S/ 0.00 y {formatMoney(maxAlloc)}.</p>}
        <div className="actions">
          <button className="btn ghost" onClick={onClose}>Cancelar</button>
          <button className="btn primary" onClick={save} disabled={invalid}>Guardar</button>
        </div>
      </div>
    </Sheet>
  );
}
