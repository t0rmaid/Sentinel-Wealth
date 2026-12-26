import React from 'react';
import { BANK_LOGO_LABELS, type BankLogoId } from '../utils/bankLogos';

interface BankLogoProps {
  id: BankLogoId;
  size?: number;
  className?: string;
  /** Se true (default) espone role/aria-label; nelle liste decorative può essere disattivato. */
  labeled?: boolean;
}

/**
 * Loghi minimal monocromatici (currentColor) per Revolut, BPER, Directa e Buddybank.
 * Monogrammi geometrici disegnati inline: nessuna immagine esterna, adatti a dark/light.
 */
export const BankLogo: React.FC<BankLogoProps> = ({ id, size = 16, className, labeled = true }) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.25,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'data-bank-logo': id,
    'aria-hidden': labeled ? undefined : true,
    role: labeled ? 'img' : undefined,
    'aria-label': labeled ? `Logo ${BANK_LOGO_LABELS[id]}` : undefined,
  };

  if (id === 'revolut') {
    return (
      <svg {...common}>
        <path d="M7 19V5h5.6a4.2 4.2 0 0 1 0 8.4H9.3" />
        <path d="M12.3 13.4 16.8 19" />
      </svg>
    );
  }

  if (id === 'bper') {
    return (
      <svg {...common}>
        <path d="M8 5h3.9a3.5 3.5 0 0 1 0 7H8" />
        <path d="M8 12h4.6a3.5 3.5 0 0 1 0 7H8" />
      </svg>
    );
  }

  if (id === 'directa') {
    return (
      <svg {...common}>
        <path d="M7 5h3.4a7 7 0 0 1 0 14H7z" />
        <path d="M10.6 9.4 13.2 12l-2.6 2.6" strokeWidth={1.9} />
      </svg>
    );
  }

  // buddybank: "b" minuscola con asta alta e pancia tonda
  return (
    <svg {...common}>
      <path d="M8 4.8V19h3.1a4.6 4.6 0 0 0 0-9.2H8" />
    </svg>
  );
};
