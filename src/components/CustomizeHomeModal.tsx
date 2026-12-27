import React, { useMemo, useState } from 'react';
import { CreditCard, GripVertical, Landmark, Plus, Search, X } from 'lucide-react';
import type { Account, HomeSectionId } from '../types';
import { resolveBankLogoId } from '../utils/bankLogos';
import { sameAccountLabel } from '../utils/accounts';
import { BankLogo } from './BankLogo';
import { PickerSelect } from './PickerSelect';
import { useModalA11y } from '../hooks/useModalA11y';

export interface HomeSectionConfig {
  id: HomeSectionId;
  label: string;
  enabled: boolean;
}

const TX_LIMIT_OPTIONS = [6, 10, 15, 20];

interface CustomizeHomeModalProps {
  open: boolean;
  onClose: () => void;
  sections: HomeSectionConfig[];
  onToggleSection: (id: HomeSectionId) => void;
  onReorderSections: (fromId: HomeSectionId, toId: HomeSectionId) => void;
  recentTxLimit: number;
  onRecentTxLimitChange: (limit: number) => void;
  accounts: Account[];
  showBankLogos?: boolean;
  onTogglePinAccount: (accountId: string) => void;
  onReorderPinnedAccounts: (fromId: string, toId: string) => void;
}

export const CustomizeHomeModal: React.FC<CustomizeHomeModalProps> = ({
  open,
  onClose,
  sections,
  onToggleSection,
  onReorderSections,
  recentTxLimit,
  onRecentTxLimitChange,
  accounts,
  showBankLogos = true,
  onTogglePinAccount,
  onReorderPinnedAccounts,
}) => {
  const [draggingSection, setDraggingSection] = useState<HomeSectionId | null>(null);
  const [dragOverSection, setDragOverSection] = useState<HomeSectionId | null>(null);

  const [draggingAccount, setDraggingAccount] = useState<string | null>(null);
  const [dragOverAccount, setDragOverAccount] = useState<string | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [accountSearch, setAccountSearch] = useState('');

  const pinnedAccounts = useMemo(() => accounts.filter((a) => a.isPinned), [accounts]);
  const unpinnedAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    return accounts
      .filter((a) => !a.isPinned)
      .filter((a) => !q || a.name.toLowerCase().includes(q) || (a.institution?.toLowerCase().includes(q) ?? false));
  }, [accounts, accountSearch]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Personalizza Home"
        className="fade-in max-h-[88dvh] w-full max-w-[440px] overflow-y-auto overscroll-contain p-5 outline-none sm:p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-xl)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-[17px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Personalizza Home
            </h2>
            <p className="mt-0.5 text-[13px]" style={{ color: 'var(--text-muted)' }}>
              Trascina le righe per riordinare sezioni e conti.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Chiudi"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        {/* Draggable Sections */}
        <div className="space-y-1">
          <div className="mb-1.5 text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Sezioni visibili
          </div>
          {sections.map((sec) => {
            const isOver = dragOverSection === sec.id && draggingSection !== sec.id;
            return (
              <div
                key={sec.id}
                draggable
                onDragStart={() => setDraggingSection(sec.id)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverSection !== sec.id) setDragOverSection(sec.id);
                }}
                onDragLeave={() => setDragOverSection(null)}
                onDrop={() => {
                  if (draggingSection && draggingSection !== sec.id) {
                    onReorderSections(draggingSection, sec.id);
                  }
                  setDraggingSection(null);
                  setDragOverSection(null);
                }}
                onDragEnd={() => {
                  setDraggingSection(null);
                  setDragOverSection(null);
                }}
                className="flex min-h-11 cursor-grab items-center justify-between gap-2 rounded-lg px-2 py-2.5 transition-colors active:cursor-grabbing sm:min-h-0 sm:py-2"
                style={{
                  backgroundColor: isOver ? 'var(--accent-soft)' : draggingSection === sec.id ? 'var(--bg-elevated)' : 'transparent',
                  borderBottom: '1px solid var(--border-hairline)',
                  opacity: draggingSection === sec.id ? 0.6 : 1,
                }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <GripVertical size={16} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                  <label className="flex cursor-pointer items-center gap-2 text-[16px]">
                    <input
                      type="checkbox"
                      checked={sec.enabled}
                      onChange={() => onToggleSection(sec.id)}
                      className="h-4 w-4 accent-[var(--accent-primary)]"
                    />
                    <span style={{ color: sec.enabled ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                      {sec.label}
                    </span>
                  </label>
                </div>

                {sec.id === 'recentTx' && (
                  <div
                    className="w-[116px] shrink-0"
                    onClick={(e) => e.stopPropagation()}
                    onDragStart={(e) => e.preventDefault()}
                  >
                    <PickerSelect
                      ariaLabel="Numero transazioni recenti"
                      title="Transazioni recenti"
                      value={String(recentTxLimit)}
                      onChange={(v) => onRecentTxLimitChange(Number(v))}
                      options={TX_LIMIT_OPTIONS.map((n) => ({
                        value: String(n),
                        label: `${n} righe`,
                      }))}
                      triggerClassName="min-h-11 w-full px-2.5 py-1.5 text-sm font-medium tabular-nums sm:min-h-8"
                      triggerStyle={{
                        backgroundColor: 'var(--bg-input)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: 6,
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Draggable Pinned Accounts (unlimited) + compact searchable picker */}
        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Conti preferiti
            </span>
            <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {pinnedAccounts.length} in Home
            </span>
          </div>

          <div className="space-y-0.5">
            {pinnedAccounts.length === 0 ? (
              <div className="py-3 text-sm" style={{ color: 'var(--text-muted)' }}>
                Nessun conto selezionato.
              </div>
            ) : (
              pinnedAccounts.map((acc) => {
                const isOver = dragOverAccount === acc.id && draggingAccount !== acc.id;
                return (
                  <div
                    key={acc.id}
                    draggable
                    onDragStart={() => setDraggingAccount(acc.id)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverAccount !== acc.id) setDragOverAccount(acc.id);
                    }}
                    onDragLeave={() => setDragOverAccount(null)}
                    onDrop={() => {
                      if (draggingAccount && draggingAccount !== acc.id) {
                        onReorderPinnedAccounts(draggingAccount, acc.id);
                      }
                      setDraggingAccount(null);
                      setDragOverAccount(null);
                    }}
                    onDragEnd={() => {
                      setDraggingAccount(null);
                      setDragOverAccount(null);
                    }}
                    className="flex min-h-11 cursor-grab items-center justify-between gap-2 rounded-lg px-2 py-2.5 text-[16px] active:cursor-grabbing sm:min-h-0 sm:py-2"
                    style={{
                      backgroundColor: isOver ? 'var(--accent-soft)' : draggingAccount === acc.id ? 'var(--bg-elevated)' : 'transparent',
                      borderBottom: '1px solid var(--border-hairline)',
                      opacity: draggingAccount === acc.id ? 0.6 : 1,
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <GripVertical size={16} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                      {(() => {
                        const logoId = showBankLogos ? resolveBankLogoId(acc.institution) : null;
                        return (
                          <span className="shrink-0" style={{ color: logoId ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                            {logoId ? (
                              <BankLogo id={logoId} size={16} labeled={false} />
                            ) : acc.type === 'card' ? (
                              <CreditCard size={15} strokeWidth={1.5} />
                            ) : (
                              <Landmark size={15} strokeWidth={1.5} />
                            )}
                          </span>
                        );
                      })()}
                      <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                        {acc.name}
                      </span>
                      {acc.parentAccountId && (
                        <span
                          data-pocket-badge
                          className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                        >
                          Pocket
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onTogglePinAccount(acc.id)}
                      className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] sm:h-8 sm:w-8"
                      style={{ color: 'var(--text-muted)' }}
                      aria-label={`Rimuovi ${acc.name} dalla Home`}
                    >
                      <X size={15} strokeWidth={1.5} />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Collapsible searchable picker for adding more accounts cleanly */}
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setPickerOpen((o) => !o)}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] sm:min-h-0 sm:py-1.5"
              style={{
                border: '1px solid var(--border-hairline)',
                color: 'var(--accent-primary)',
              }}
            >
              <Plus size={15} strokeWidth={2} />
              Aggiungi conto
            </button>

            {pickerOpen && (
              <div
                className="fade-in mt-2 overflow-hidden p-2"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 'var(--radius-md)',
                }}
              >
                <div className="relative mb-1.5">
                  <Search
                    size={15}
                    strokeWidth={1.5}
                    className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type="text"
                    autoFocus
                    placeholder="Cerca conto o banca..."
                    value={accountSearch}
                    onChange={(e) => setAccountSearch(e.target.value)}
                    className="w-full py-2 pr-2.5 pl-8 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-hairline)',
                      borderRadius: '6px',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <div className="max-h-48 overflow-y-auto">
                  {unpinnedAccounts.length === 0 ? (
                    <div className="px-2 py-2 text-sm" style={{ color: 'var(--text-muted)' }}>
                      Tutti i conti sono già in Home.
                    </div>
                  ) : (
                    unpinnedAccounts.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          onTogglePinAccount(acc.id);
                          setAccountSearch('');
                        }}
                        className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded px-2 py-2 text-left text-sm hover:bg-[var(--bg-elevated)] sm:min-h-0 sm:py-1.5"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          {(() => {
                            const logoId = showBankLogos ? resolveBankLogoId(acc.institution) : null;
                            return (
                              <span className="shrink-0" style={{ color: logoId ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                                {logoId ? (
                                  <BankLogo id={logoId} size={15} labeled={false} />
                                ) : acc.type === 'card' ? (
                                  <CreditCard size={14} strokeWidth={1.5} />
                                ) : (
                                  <Landmark size={14} strokeWidth={1.5} />
                                )}
                              </span>
                            );
                          })()}
                          <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                            {acc.name}
                          </span>
                          {acc.parentAccountId && (
                            <span
                              data-pocket-badge
                              className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium"
                              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                            >
                              Pocket
                            </span>
                          )}
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>
                          {acc.parentAccountId
                            ? 'Pocket'
                            : acc.institution && !sameAccountLabel(acc.institution, acc.name)
                            ? acc.institution
                            : 'Liquidità'}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="hairline-t mt-5 flex justify-end pt-3.5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-5 py-2 text-sm font-medium sm:min-h-0 sm:py-1.5"
            style={{
              backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)',
            }}
          >
            Fatto
          </button>
        </div>
      </div>
    </div>
  );
};
