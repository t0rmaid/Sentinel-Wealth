import React from 'react';
import { formatEur } from '../utils/format';

interface FormattedAmountProps {
  cents: number;
  masked?: boolean;
  signed?: boolean;
  decimalClassName?: string;
}

/**
 * Formatta un importo in euro attenuando la parte decimale (`,XX`)
 * per i saldi principali (Patrimonio, Liquidità, Investimenti).
 */
export const FormattedAmount: React.FC<FormattedAmountProps> = ({
  cents,
  masked = false,
  signed = false,
  decimalClassName = 'text-[0.68em] opacity-55 font-medium',
}) => {
  const full = formatEur(cents, { masked, signed });
  if (masked) return <>{full}</>;
  const commaIdx = full.lastIndexOf(',');
  if (commaIdx === -1) return <>{full}</>;
  return (
    <>
      {full.slice(0, commaIdx)}
      <span className={decimalClassName}>{full.slice(commaIdx)}</span>
    </>
  );
};
