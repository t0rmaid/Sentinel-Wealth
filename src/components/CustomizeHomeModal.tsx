import React, { useEffect, useMemo, useState } from 'react';
import { GripVertical, Plus, Search, X } from 'lucide-react';
import type { Account, HomeSectionId } from '../types';
import { accountNameMentionsInstitution } from '../utils/accounts';
import { normalizeInstitutionLabel } from '../utils/bankLogos';
import { AccountIcon } from './AccountIcon';
import { PickerSelect } from './PickerSelect';
import { useModalA11y } from '../hooks/useModalA11y';

export interface HomeSectionConfig {
  id: HomeSectionId;
  label: string;
  enabled: boolean;
}

export interface HomeCustomizationDraft {
  sections: HomeSectionConfig[];
  recentTxLimit: number;
  pinnedAccountIds: string[];
}

const TX_LIMIT_OPTIONS = [6, 10, 15, 20];

interface CustomizeHomeModalProps {
  open: boolean;
  onClose: () => void;
  sections: HomeSectionConfig[];
  onApply: (next: HomeCustomizationDraft) => void;
  recentTxLimit: number;
  accounts: Account[];
}

interface DraftPinnedAccount {
  account: Account;
  institutionLabel: string;
}

export const CustomizeHomeModal: React.FC<CustomizeHomeModalProps> = ({
  open,
  onClose,
  sections,
  onApply,
  recentTxLimit,
  accounts,
}) => {
  const [draggingSection, setDraggingSection] = useState<HomeSectionId | null>(null);
  const [dragOverSection, setDragOverSection] = useState<HomeSectionId | null>(null);

  const [draggingAccount, setDraggingAccount] = useState<string | null>(null);
  const [dragOverAccount, setDragOverAccount] = useState<string | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [accountSearch, setAccountSearch] = useState('');

  // ADR-088: stato bozza locale, applicato al genitore solo con "Fatto".
  const [draftSections, setDraftSections] = useState<HomeSectionConfig[]>(sections);
  const [draftRecentTxLimit, setDraftRecentTxLimit] = useState<number>(recentTxLimit);
  const [draftPinnedIds, setDraftPinnedIds] = useState<string[]>(() =>
    accounts.filter((a) => a.isPinned).map((a) => a.id)
  );

  useEffect(() => {
    if (!open) return;
    setDraftSections(sections);
    setDraftRecentTxLimit(recentTxLimit);
    setDraftPinnedIds(accounts.filter((a) => a.isPinned).map((a) => a.id));
    setDraggingSection(null);
    setDragOverSection(null);
    setDraggingAccount(null);
    setDragOverAccount(null);
    setPickerOpen(false);
    setAccountSearch('');
    // Inizializza la bozza solo all'apertura della modale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pinnedAccounts = useMemo<DraftPinnedAccount[]>(() => {
    return draftPinnedIds
      .map((id) => accounts.find((a) => a.id === id))
      .filter((a): a is Account => Boolean(a))
      .map((account) => ({
        account,
        institutionLabel: normalizeInstitutionLabel(account.institution),
      }));
  }, [accounts, draftPinnedIds]);

  const unpinnedAccounts = useMemo(() => {
    const pinned = new Set(draftPinnedIds);
    const q = accountSearch.trim().toLowerCase();
    return accounts
      .filter((a) => !pinned.has(a.id))
      .map((account) => ({
        account,
        institutionLabel: normalizeInstitutionLabel(account.institution),
      }))
      .filter(({ account, institutionLabel }) => {
        if (!q) return true;
        return (
          account.name.toLowerCase().includes(q) ||
          institutionLabel.toLowerCase().includes(q) ||
          (account.institution?.toLowerCase().includes(q) ?? false)
        );
      });
  }, [accounts, accountSearch, draftPinnedIds]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  if (!open) return null;

  const handleToggleSection = (id: HomeSectionId) => {
    setDraftSections((prev) => prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)));
  };

  const handleReorderSections = (fromId: HomeSectionId, toId: HomeSectionId) => {
    setDraftSections((prev) => {
      const fromIdx = prev.findIndex((s) => s.id === fromId);
      const toIdx = prev.findIndex((s) => s.id === toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const copy = [...prev];
      const [item] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, item);
      return copy;
    });
  };

  const handleTogglePin = (accountId: string) => {
    setDraftPinnedIds((prev) =>
      prev.includes(accountId) ? prev.filter((id) => id !== accountId) : [...prev, accountId]
    );
  };

  const handleReorderPinned = (fromId: string, toId: string) => {
    setDraftPinnedIds((prev) => {
      const fromIdx = prev.indexOf(fromId);
      const toIdx = prev.indexOf(toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const copy = [...prev];
      const [item] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, item);
      return copy;
    });
  };

  const handleCommit = () => {
    onApply({
      sections: draftSections,
      recentTxLimit: draftRecentTxLimit,
      pinnedAccountIds: draftPinnedIds,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Personalizza Home"
        className="m3-sheet-enter flex max-h-[88dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-[26px] outline-none sm:rounded-[20px]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-5 pt-4 pb-3 sm:px-6 sm:pt-6">
          <div className="mb-3 flex justify-center sm:hidden">
            <span
              className="h-1 w-9 rounded-full"
              style={{ backgroundColor: 'var(--border-strong)' }}
            />
          </div>
          <div className="flex items-center justify-between">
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
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-2 sm:px-6">
        {/* Draggable Sections */}
        <div className="space-y-1">
          <div className="mb-1.5 text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Sezioni visibili
          </div>
          {draftSections.map((sec) => {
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
                    handleReorderSections(draggingSection, sec.id);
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
                      onChange={() => handleToggleSection(sec.id)}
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
                      value={String(draftRecentTxLimit)}
                      onChange={(v) => setDraftRecentTxLimit(Number(v))}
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
              pinnedAccounts.map(({ account: acc }) => {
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
                        handleReorderPinned(draggingAccount, acc.id);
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
                      <span className="shrink-0" style={{ color: 'var(--text-primary)' }}>
                        <AccountIcon account={acc} size={16} showBroker />
                      </span>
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
                      onClick={() => handleTogglePin(acc.id)}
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
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPickerOpen((o) => !o)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] sm:min-h-0 sm:py-1.5"
                style={{
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--accent-primary)',
                }}
              >
                <Plus size={15} strokeWidth={2} />
                Aggiungi conto
              </button>
            </div>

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
                    unpinnedAccounts.map(({ account: acc, institutionLabel }) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          handleTogglePin(acc.id);
                          setAccountSearch('');
                        }}
                        className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded px-2 py-2 text-left text-sm hover:bg-[var(--bg-elevated)] sm:min-h-0 sm:py-1.5"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                            <AccountIcon account={acc} size={15} showBroker />
                          </span>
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
                            : institutionLabel &&
                                !accountNameMentionsInstitution(acc.name, institutionLabel)
                            ? institutionLabel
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

        </div>

        <div className="hairline-t shrink-0 px-5 pt-3.5 pb-5 sm:px-6 sm:pb-6">
          <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-sm font-medium hover:bg-[var(--bg-elevated)] sm:min-h-0 sm:flex-none sm:py-1.5"
            style={{
              border: '1px solid var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            Annulla
          </button>
          <button
            type="button"
            onClick={handleCommit}
            className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl px-5 py-2 text-sm font-semibold sm:min-h-0 sm:flex-none sm:py-1.5"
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
    </div>
  );
};
