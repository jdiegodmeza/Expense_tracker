import { ChevronDown, ChevronUp, RotateCw, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ico } from '../../components/Icon';
import { Field, Money, MoneyInput, Segmented } from '../../components/ui';
import { PHOTO_USED_KEY } from '../../components/WelcomeGuide';
import { db, newId } from '../../db/db';
import { METHOD_LABEL, type PaymentMethod, type Transaction } from '../../db/types';
import { batchDuplicates, draftFromReading, draftProblem, type BatchDraft } from '../../domain/batch';
import { formatDate } from '../../domain/dates';
import { normalizeName } from '../../domain/duplicates';
import { accountForMethod } from '../../domain/methods';
import { useAccounts, useCategories, useSettings, useTransactions } from '../../hooks';
import { LOW_CONFIDENCE, readReceipt, type ReceiptReading } from '../../ocr/recognize';
import { AccountSelect } from '../onboarding/Onboarding';

type Status = 'pendiente' | 'leyendo' | 'listo' | 'error' | 'omitido';

interface Item {
  key: string;
  status: Status;
  reading?: ReceiptReading;
  draft?: BatchDraft;
  include: boolean;
  open: boolean;
}

/**
 * Varias fotos a la vez: se leen una por una en el celular y luego se revisan en una lista.
 * Las imágenes no se guardan: solo viven en memoria mientras estás en esta pantalla.
 */
export function BatchImport({ files, truncated, onCancel }: { files: File[]; truncated: number; onCancel: () => void }) {
  const navigate = useNavigate();
  const settings = useSettings();
  const accounts = useAccounts();
  const categories = useCategories();
  const transactions = useTransactions();
  const ready = Boolean(settings && accounts && categories && transactions);

  const [items, setItems] = useState<Item[]>(() =>
    files.map((f, i) => ({ key: `${i}-${f.name}`, status: 'pendiente', include: false, open: false })));
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false); // marcar en rojo solo después de intentar guardar
  const stop = useRef(false);
  const started = useRef(false);
  const ctx = useRef({ settings, accounts, categories, transactions });
  useEffect(() => { ctx.current = { settings, accounts, categories, transactions }; });

  // Vistas previas en memoria; se liberan al salir de la pantalla.
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setThumbs(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);
  // Al salir de la pantalla se deja de leer.
  useEffect(() => {
    stop.current = false;
    return () => { stop.current = true; };
  }, []);

  const update = (i: number, patch: Partial<Item>) =>
    setItems((list) => list.map((it, j) => (j === i ? { ...it, ...patch } : it)));

  // Leer las imágenes una tras otra (el OCR usa un solo motor, en paralelo no sería más rápido).
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    (async () => {
      for (let i = 0; i < files.length; i++) {
        if (stop.current) {
          setItems((list) => list.map((it) => (it.status === 'pendiente' ? { ...it, status: 'omitido' } : it)));
          break;
        }
        update(i, { status: 'leyendo' });
        setProgress(0);
        try {
          const reading = await readReceipt(files[i], { autoRotate: true }, (p) => setProgress(p));
          const c = ctx.current;
          const draft = draftFromReading(reading.parsed, {
            settings: c.settings!, accounts: c.accounts!, categories: c.categories!, transactions: c.transactions!,
          });
          update(i, { status: 'listo', reading, draft, include: Boolean(draft.amount) });
        } catch (e) {
          console.error(e);
          update(i, { status: 'error' });
        }
      }
      localStorage.setItem(PHOTO_USED_KEY, '1');
      localStorage.setItem('mf-ocr-ready', '1');
    })();
  }, [ready, files]);

  const drafts = items.map((it) => it.draft ?? null);
  const dups = useMemo(() => batchDuplicates(drafts, transactions ?? []), [drafts, transactions]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al terminar la lectura, los duplicados empiezan sin marcar (el usuario decide).
  const dupsUnchecked = useRef(new Set<string>());
  useEffect(() => {
    items.forEach((it, i) => {
      if (it.status === 'listo' && dups.has(i) && !dupsUnchecked.current.has(it.key)) {
        dupsUnchecked.current.add(it.key);
        update(i, { include: false });
      }
    });
  }, [items, dups]);

  if (!settings || !accounts || !categories) return null;

  const done = items.filter((it) => !['pendiente', 'leyendo'].includes(it.status)).length;
  const reading = done < items.length;
  const current = items.findIndex((it) => it.status === 'leyendo');
  const selected = items.filter((it) => it.include && it.draft);
  const activeAccounts = accounts.filter((a) => !a.archived);

  const setDraft = (i: number, patch: Partial<BatchDraft>) =>
    setItems((list) => list.map((it, j) => (j === i && it.draft ? { ...it, draft: { ...it.draft, ...patch } } : it)));

  const saveAll = async () => {
    setError('');
    setAttempted(true);
    const bad = items.map((it, i) => (it.include && it.draft && draftProblem(it.draft) ? i : -1)).filter((i) => i >= 0);
    if (bad.length) {
      // Abrir el editor solo si falta algo que no está a la vista (la categoría ya se elige en la fila).
      setItems((list) => list.map((it, i) => (bad.includes(i) && draftProblem(it.draft!) !== 'Elige la categoría' ? { ...it, open: true } : it)));
      return setError(bad.length === 1
        ? 'Una de las seleccionadas está incompleta: revisa la marcada en rojo.'
        : `${bad.length} de las seleccionadas están incompletas: revisa las marcadas en rojo.`);
    }
    if (!selected.length) return setError('No hay movimientos seleccionados.');
    setSaving(true);
    const now = Date.now();
    const txs: Transaction[] = selected.map((it, k) => {
      const d = it.draft!;
      return {
        id: newId(), date: d.date, time: d.time || undefined, amount: d.amount!, type: d.type,
        accountId: d.accountId, categoryId: d.categoryId, subcategoryId: d.subcategoryId || undefined,
        method: d.method, counterparty: d.counterparty.trim(), note: d.note.trim(),
        createdAt: now + k, updatedAt: now + k,
      };
    });
    // Aprender los nombres corregidos, igual que al registrar una sola foto.
    const aliases = { ...(settings.merchantAliases ?? {}) };
    for (const it of selected) {
      const { ocrCounterparty: o, counterparty: c } = it.draft!;
      if (o && c.trim() && normalizeName(o) !== normalizeName(c)) aliases[normalizeName(o)] = c.trim();
    }
    await db.transaction('rw', db.transactions, db.settings, async () => {
      await db.transactions.bulkPut(txs);
      await db.settings.update('app', { merchantAliases: aliases, lastMethod: selected[selected.length - 1].draft!.method });
    });
    navigate('/historial', { state: { toast: `Se guardaron ${txs.length} movimientos` } });
  };

  return (
    <>
      {truncated > 0 && <p className="notice warn">Elegiste más de {files.length} imágenes: se leerán las primeras {files.length}.</p>}

      {reading && (
        <div className="card">
          <p>Leyendo {Math.min(done + 1, items.length)} de {items.length}…</p>
          <progress value={done + (current >= 0 ? progress : 0)} max={items.length} style={{ width: '100%' }} />
          <button className="btn small ghost" onClick={() => { stop.current = true; }}>Detener después de esta</button>
        </div>
      )}

      <ul className="batch-list">
        {items.map((it, i) => {
          const d = it.draft;
          const problem = d ? draftProblem(d) : '';
          const kind = d?.type === 'ingreso' ? 'ingreso' : 'gasto';
          const mains = categories.filter((c) => c.kind === kind && !c.parentId && !c.archived);
          const subs = d ? categories.filter((c) => c.parentId === d.categoryId && !c.archived) : [];
          return (
            <li key={it.key} className={`card batch-item ${attempted && it.include && problem ? 'invalid' : ''} ${it.include ? '' : 'off'}`}>
              <div className="batch-head">
                <label className="batch-check" aria-label="Incluir">
                  <input type="checkbox" checked={it.include} disabled={!d}
                    onChange={(e) => update(i, { include: e.target.checked })} />
                </label>
                <img className="batch-thumb" src={thumbs[i]} alt="" style={{ transform: `rotate(${it.reading?.rotation ?? 0}deg)` }} />
                <div className="grow">
                  {d ? (
                    <>
                      <strong>{d.counterparty || <em className="muted">Sin nombre</em>}</strong>
                      <div className="muted small">{formatDate(d.date)}{d.time ? ` ${d.time}` : ''} · {METHOD_LABEL[d.method]}{d.type === 'ingreso' ? ' · Ingreso' : ''}</div>
                    </>
                  ) : (
                    <span className="muted">{{ pendiente: 'En espera…', leyendo: 'Leyendo…', error: 'No se pudo leer', omitido: 'No se leyó', listo: '' }[it.status]}</span>
                  )}
                </div>
                {d && (d.amount ? <Money cents={d.amount} className={d.type === 'ingreso' ? 'pos' : ''} /> : <em className="muted small">sin monto</em>)}
              </div>

              {d && (
                <>
                  <div className="batch-tags">
                    {it.include && problem && <span className={`tag ${attempted ? 'danger' : 'gray'}`}>{problem}</span>}
                    {dups.has(i) && <span className="tag warn">Posible duplicado</span>}
                    {it.reading?.autoRotated && <span className="tag gray"><Ico as={RotateCw} size={12} /> enderezada</span>}
                    {it.reading && it.reading.confidence < LOW_CONFIDENCE && <span className="tag warn">Lectura difícil</span>}
                    {it.reading?.parsed.warning && <span className="tag warn">{it.reading.parsed.warning}</span>}
                  </div>
                  <div className="row2">
                    <select aria-label="Categoría" value={d.categoryId} onChange={(e) => setDraft(i, { categoryId: e.target.value, subcategoryId: '' })}>
                      <option value="" disabled>Categoría…</option>
                      {mains.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <button className="btn small ghost" onClick={() => update(i, { open: !it.open })}>
                      <Ico as={it.open ? ChevronUp : ChevronDown} size={16} /> {it.open ? 'Cerrar' : 'Editar'}
                    </button>
                  </div>
                  {it.open && (
                    <div className="form batch-edit">
                      <Segmented value={d.type} onChange={(t) => setDraft(i, { type: t, categoryId: '', subcategoryId: '' })} options={[
                        { value: 'gasto', label: 'Gasto' }, { value: 'ingreso', label: 'Ingreso' },
                      ]} />
                      <Field label="Monto"><MoneyInput value={d.amount} onChange={(v) => setDraft(i, { amount: v })} /></Field>
                      <div className="row2">
                        <Field label="Fecha"><input type="date" value={d.date} onChange={(e) => setDraft(i, { date: e.target.value })} /></Field>
                        <Field label="Hora"><input type="time" value={d.time ?? ''} onChange={(e) => setDraft(i, { time: e.target.value })} /></Field>
                      </div>
                      <Field label="Comercio o persona"><input value={d.counterparty} onChange={(e) => setDraft(i, { counterparty: e.target.value })} /></Field>
                      <div className="row2">
                        <Field label="Método">
                          <select value={d.method} onChange={(e) => {
                            const m = e.target.value as PaymentMethod;
                            setDraft(i, { method: m, accountId: accountForMethod(m, settings, accounts) ?? d.accountId });
                          }}>
                            {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
                          </select>
                        </Field>
                        <Field label="Cuenta"><AccountSelect accounts={activeAccounts} value={d.accountId} onChange={(v) => setDraft(i, { accountId: v })} /></Field>
                      </div>
                      {subs.length > 0 && (
                        <Field label="Subcategoría">
                          <select value={d.subcategoryId} onChange={(e) => setDraft(i, { subcategoryId: e.target.value })}>
                            <option value="">(ninguna)</option>
                            {subs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                          </select>
                        </Field>
                      )}
                      <Field label="Nota"><input value={d.note} onChange={(e) => setDraft(i, { note: e.target.value })} /></Field>
                      <button className="btn small ghost danger-text" onClick={() => update(i, { include: false, open: false })}>
                        <Ico as={Trash2} size={16} /> No registrar esta
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>

      {error && <p className="error">{error}</p>}
      <div className="actions batch-actions">
        <button className="btn ghost" onClick={onCancel} disabled={saving}>Cancelar</button>
        <button className="btn primary" onClick={saveAll} disabled={reading || saving || selected.length === 0}>
          {reading ? 'Leyendo…' : `Guardar ${selected.length} ${selected.length === 1 ? 'movimiento' : 'movimientos'}`}
        </button>
      </div>
    </>
  );
}
