import React from 'react';
import { Banknote, CreditCard, Landmark, PiggyBank, TrendingUp } from 'lucide-react';
import type { Account } from '../types';
import { resolveBankLogoId, type BankLogoId } from '../utils/bankLogos';
import { BankLogo } from './BankLogo';
import { CategoryIcon } from './CategoryIcon';

/** ADR-068: il logo banca è per-conto; undefined = conti storici/demo (logo visibile), false = disattivato. */
export function getAccountLogoId(
  account: Pick<Account, 'institution' | 'showBankLogo'> | null | undefined
): BankLogoId | null {
  if (!account) return null;
  if (account.showBankLogo === false) return null;
  return resolveBankLogoId(account.institution);
}

export function getAccountVisualKey(
  account: Pick<Account, 'institution' | 'showBankLogo' | 'icon' | 'type'>
): string {
  const logoId = getAccountLogoId(account);
  if (logoId) return `logo:${logoId}`;
  if (account.icon) return `icon:${account.icon}`;
  return `type:${account.type}`;
}

interface AccountIconProps {
  account: Pick<Account, 'institution' | 'showBankLogo' | 'icon' | 'type' | 'isBroker'>;
  size?: number;
  strokeWidth?: number;
  showBroker?: boolean;
}

/**
 * Icona conto unificata: logo banca (se attivo) → icona personalizzata → fallback per tipo.
 * Usata in Conti, Home, picker, carte, cestino e modali.
 */
export const AccountIcon: React.FC<AccountIconProps> = ({
  account,
  size = 16,
  strokeWidth = 1.5,
  showBroker = false,
}) => {
  const logoId = getAccountLogoId(account);
  if (logoId) return <BankLogo id={logoId} size={size} labeled={false} />;
  if (account.icon) return <CategoryIcon name={account.icon} size={size} strokeWidth={strokeWidth} />;
  if (account.type === 'card') return <CreditCard size={size} strokeWidth={strokeWidth} />;
  if (showBroker && account.isBroker) return <TrendingUp size={size} strokeWidth={strokeWidth} />;
  if (account.type === 'savings_deposit') return <PiggyBank size={size} strokeWidth={strokeWidth} />;
  if (account.type === 'cash') return <Banknote size={size} strokeWidth={strokeWidth} />;
  return <Landmark size={size} strokeWidth={strokeWidth} />;
};
