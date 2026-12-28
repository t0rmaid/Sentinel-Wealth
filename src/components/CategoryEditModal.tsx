import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import type { Category } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import { validateCategoryUpdate } from '../utils/categories';
import { CategoryIcon } from './CategoryIcon';
import { CategoryIconPicker } from './CategoryIconPicker';
import { PickerSelect } from './PickerSelect';

interface CategoryEditModalProps {
  open: boolean;
  category: Category | null;
  categories: Category[];
  onClose: () => void;
  onSave: (updated: Category) => void;
}

/**
 * ADR-065: modifica di una categoria/sottocategoria esistente (nome, tipo,
 * categoria principale, icona). Le regole di integrità sono in
 * `validateCategoryUpdate`; la categoria di sistema Rettifica saldo è protetta.
 */
export const CategoryEditModal: React.FC<CategoryEditModalProps> = ({
  open,
  category,
  categories,
  onClose,
  onSave,
}) => {
  const isOpen = open && Boolean(category);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [parentId, setParentId] = useState('');
  const [icon, setIcon] = useState('tag');
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose);

  useEffect(() => {
    if (!isOpen || !category) return;
    setName(category.name);
    setKind(category.kind);
    setParentId(category.parentId ?? '');
    setIcon(category.icon || 'tag');
    setIconPickerOpen(false);
    setError(null);
  }, [isOpen, category]);

  const hasChildren = useMemo(
    () => Boolean(category && categories.some((c) => c.parentId === category.id)),
    [category, categories]
  );

  const parentOptions = useMemo(
    () => [
      { value: '', label: 'Categoria principale' },
      ...categories
        .filter((c) => !c.parentId && c.kind === kind && c.id !== category?.id)
        .map((c) => ({ value: c.id, label: `Dentro: ${c.name}` })),
    ],
    [categories, kind, category?.id]
  );

  if (!isOpen || !category) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = validateCategoryUpdate(categories, category.id, {
      name,
      kind,
      parentId: parentId || null,
      icon,
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSave(result.category);
  };

  return createPortal(
    <>
      <div
        data-category-edit-modal
        className="fixed inset-0 z-[68] flex items-end justify-center p-0 sm:items-center sm:p-4"
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
        onClick={onClose}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Modifica categoria"
          className="m3-sheet-enter max-h-[92dvh] w-full max-w-[440px] overflow-y-auto rounded-t-[24px] p-5 pb-6 outline-none sm:rounded-[20px] sm:p-6"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[16px] leading-tight font-semibold" style={{ color: 'var(--text-primary)' }}>
                Modifica categoria
              </h2>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {category.parentId ? 'Sottocategoria' : 'Categoria principale'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi modifica categoria"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <X size={18} strokeWidth={1.6} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="category-edit-name"
                className="block text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                Nome
              </label>
              <input
                id="category-edit-name"
                data-category-edit-name
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                autoComplete="off"
                className="min-h-11 w-full px-3 py-2 text-sm"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <span
                  className="block text-[11px] font-semibold tracking-wider uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Tipo
                </span>
                <div
                  role="group"
                  aria-label="Tipo categoria"
                  className="inline-flex w-full gap-1 rounded-lg p-0.5"
                  style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
                >
                  {(
                    [
                      { id: 'expense', label: 'Spese' },
                      { id: 'income', label: 'Guadagni' },
                    ] as const
                  ).map((opt) => {
                    const active = kind === opt.id;
                    const disabled = hasChildren;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-category-edit-kind={opt.id}
                        aria-pressed={active}
                        disabled={disabled}
                        onClick={() => {
                          setKind(opt.id);
                          setParentId('');
                          if (error) setError(null);
                        }}
                        className="min-h-10 flex-1 cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                        style={{
                          backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                          color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                          border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <span
                  className="block text-[11px] font-semibold tracking-wider uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Categoria principale
                </span>
                <PickerSelect
                  ariaLabel="Categoria principale"
                  title="Categoria principale"
                  value={parentId}
                  onChange={(v) => {
                    setParentId(v);
                    if (error) setError(null);
                  }}
                  disabled={hasChildren}
                  placeholder="Categoria principale"
                  options={parentOptions}
                  triggerClassName="min-h-10 w-full px-2.5 py-1.5 text-xs disabled:opacity-50"
                  triggerStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-hairline)',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                  Icona
                </div>
                <div className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {category.name === name.trim() || !name.trim() ? 'Scegli un\'icona per la categoria' : 'Icona della categoria'}
                </div>
              </div>
              <button
                type="button"
                data-category-edit-icon
                onClick={() => setIconPickerOpen(true)}
                aria-label="Cambia icona categoria"
                aria-haspopup="dialog"
                aria-expanded={iconPickerOpen}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <CategoryIcon name={icon} size={19} />
              </button>
            </div>

            {hasChildren && (
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Questa categoria ha sottocategorie: tipo e livello restano bloccati per non rompere la gerarchia.
              </p>
            )}

            {error && (
              <div
                role="alert"
                data-category-edit-error
                className="rounded-xl px-3 py-2 text-xs font-medium"
                style={{ backgroundColor: 'var(--semantic-negative-soft)', color: 'var(--semantic-negative)' }}
              >
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
                style={{ border: '1px solid var(--border-hairline)', color: 'var(--text-secondary)' }}
              >
                Annulla
              </button>
              <button
                type="submit"
                data-category-edit-save
                disabled={!name.trim()}
                className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                <Check size={14} strokeWidth={2} />
                Salva
              </button>
            </div>
          </form>
        </div>
      </div>

      <CategoryIconPicker
        open={iconPickerOpen}
        value={icon}
        onSelect={(key) => {
          setIcon(key);
          setIconPickerOpen(false);
        }}
        onClose={() => setIconPickerOpen(false)}
      />
    </>,
    document.body
  );
};
