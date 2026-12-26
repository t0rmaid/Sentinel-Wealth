import React from 'react';
import { ChevronRight, CreditCard, EyeOff, Plus, Star } from 'lucide-react';
import type { Account } from '../types';
import { formatEur } from '../utils/format';
import { resolveBankLogoId } from '../utils/bankLogos';
import { BankLogo } from './BankLogo';

interface CreditCardsViewProps {
  accounts: Account[];
  accountBalances: Map<string, number>;
  cardUsedThisCycle: Map<string, number>;
  defaultExpenseAccountId?: string;
  defaultIncomeAccountId?: string;
  showBankLogos?: boolean;
  onAddCard: () => void;
  onEditCard: (card: Account) => void;
}

export const CreditCardsView: React.FC<CreditCardsViewProps> = ({
  accounts,
  accountBalances,
  cardUsedThisCycle,
  defaultExpenseAccountId,
  defaultIncomeAccountId,
  showBankLogos = true,
  onAddCard,
  onEditCard,
}) => {
  const cards = accounts.filter((a) => a.type === 'card');

  const balanceColor = (bal: number) =>
    bal > 0
      ? 'var(--semantic-positive)'
      : bal < 0
      ? 'var(--semantic-negative)'
      : 'var(--text-secondary)';

  return (
    <div className="fade-in space-y-6">
      <div className="hairline-b pb-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <CreditCard
              size={16}
              strokeWidth={1.5}
              className="shrink-0"
              style={{ color: 'var(--accent-primary)' }}
            />
            <h2 className="truncate text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              Carte di Credito
            </h2>
          </div>

          <button
            type="button"
            onClick={onAddCard}
            className="m3-pressable inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium sm:min-h-9"
            style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
          >
            <Plus size={14} strokeWidth={2} />
            Nuova carta
          </button>
        </div>
        <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Le spese entrano subito nel Bilancio del mese in cui le effettui; l’addebito del mese successivo è un
          trasferimento a somma zero.
        </p>
      </div>

      {cards.length === 0 ? (
        <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          Nessuna carta di credito configurata.
        </div>
      ) : (
        <div className="space-y-5">
          {cards.map((card) => {
            const bal = accountBalances.get(card.id) ?? 0;
            const limit = card.creditLimitCents ?? 0;
            const used = cardUsedThisCycle.get(card.id) ?? 0;
            const remaining = Math.max(0, limit - used);
            const usagePct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
            const linked = accounts.find((a) => a.id === card.linkedCheckingAccountId);
            const isDefExp = card.id === defaultExpenseAccountId;
            const isDefInc = card.id === defaultIncomeAccountId;
            const isHidden = Boolean(card.isHiddenFromTotals);
            const logoId = showBankLogos ? resolveBankLogoId(card.institution) : null;
            const showInstitution =
              Boolean(card.institution) &&
              card.institution!.trim().toLowerCase() !== card.name.trim().toLowerCase();

            return (
              <section key={card.id} className="hairline-b pb-5">
                <button
                  type="button"
                  data-card-row={card.id}
                  onClick={() => onEditCard(card)}
                  aria-label={`Modifica ${card.name}${isHidden ? ', carta nascosta' : ''}, saldo ${formatEur(bal)}`}
                  className="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--bg-surface)] active:bg-[var(--bg-surface)]"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: logoId ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        color: logoId ? 'var(--text-primary)' : 'var(--text-muted)',
                      }}
                      aria-hidden="true"
                    >
                      {logoId ? (
                        <BankLogo id={logoId} size={17} />
                      ) : (
                        <CreditCard size={16} strokeWidth={1.5} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className="flex min-w-0 items-center gap-1.5 text-[15px] font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <span className="truncate">{card.name}</span>
                        {/* ADR-034: se default per entrambi, verde (entrate) a sinistra e rossa (uscite) a destra. */}
                        {isDefInc && (
                          <span
                            title="Predefinito entrate"
                            aria-label="Predefinito entrate"
                            data-default-star="income"
                            className="shrink-0"
                            style={{ color: 'var(--semantic-positive)' }}
                          >
                            <Star size={12} strokeWidth={1.75} fill="currentColor" />
                          </span>
                        )}
                        {isDefExp && (
                          <span
                            title="Predefinito uscite"
                            aria-label="Predefinito uscite"
                            data-default-star="expense"
                            className="shrink-0"
                            style={{ color: 'var(--semantic-negative)' }}
                          >
                            <Star size={12} strokeWidth={1.75} fill="currentColor" />
                          </span>
                        )}
                        {isHidden && (
                          <span
                            data-hidden-indicator
                            title="Carta nascosta (esclusa dal patrimonio)"
                            aria-hidden="true"
                            className="inline-flex shrink-0 items-center"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <EyeOff size={13} strokeWidth={1.5} />
                          </span>
                        )}
                      </div>
                      {showInstitution && (
                        <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                          {card.institution}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <div className="text-right tabular-nums">
                      <div
                        className="text-[10px] tracking-wider uppercase"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Saldo
                      </div>
                      <div
                        className="text-[17px] leading-tight font-semibold whitespace-nowrap"
                        style={{ color: balanceColor(bal) }}
                      >
                        {formatEur(bal)}
                      </div>
                    </div>
                    <ChevronRight
                      size={15}
                      strokeWidth={1.5}
                      aria-hidden="true"
                      style={{ color: 'var(--text-muted)' }}
                    />
                  </div>
                </button>

                {/* Structured cycle metadata (no wrapping sentence soup!) */}
                {(card.statementCloseDay || card.debitDay || linked) && (
                  <div
                    className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl px-3 py-2.5 text-xs"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Chiusura estratto
                      </div>
                      <div className="mt-0.5 font-medium tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {card.statementCloseDay ? `Giorno ${card.statementCloseDay}` : '—'}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Addebito mese succ.
                      </div>
                      <div className="mt-0.5 truncate font-medium tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {card.debitDay ? `Giorno ${card.debitDay}` : '—'}
                        {linked ? ` · ${linked.name}` : ''}
                      </div>
                    </div>
                  </div>
                )}

                {limit > 0 && (
                  <div className="mt-4">
                    <div className="mb-2.5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs tabular-nums sm:grid-cols-3 sm:gap-4">
                      <div className="min-w-0">
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          Plafond totale
                        </div>
                        <div
                          className="mt-0.5 font-semibold whitespace-nowrap"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {formatEur(limit)}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          Usato nel mese
                        </div>
                        <div
                          className="mt-0.5 font-semibold whitespace-nowrap"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {formatEur(used)}
                        </div>
                      </div>
                      <div className="col-span-2 flex items-baseline justify-between gap-3 sm:col-span-1 sm:block">
                        <div
                          className="text-[11px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Limite residuo
                        </div>
                        <div
                          className="mt-0 font-semibold whitespace-nowrap sm:mt-0.5"
                          style={{ color: 'var(--semantic-positive)' }}
                        >
                          {formatEur(remaining)}
                        </div>
                      </div>
                    </div>

                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--bg-elevated)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${usagePct}%`,
                          backgroundColor:
                            usagePct > 85 ? 'var(--semantic-negative)' : 'var(--accent-primary)',
                        }}
                      />
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
