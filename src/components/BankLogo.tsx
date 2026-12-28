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
 * Loghi minimal monocromatici (currentColor) per Revolut, BPER, Directa, Buddybank,
 * Crypto.com e PayPal. Monogrammi geometrici inline: nessuna immagine esterna, adatti a dark/light.
 * Usati solo per Conti/Carte (e broker), mai come icone categoria.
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

  if (id === 'buddybank') {
    // "b" minuscola con asta alta e pancia tonda
    return (
      <svg {...common}>
        <path d="M8 4.8V19h3.1a4.6 4.6 0 0 0 0-9.2H8" />
      </svg>
    );
  }

  if (id === 'cryptocom') {
    // Esagono con "C" centrale, richiamo minimale al marchio Crypto.com.
    return (
      <svg {...common}>
        <path d="M12 3.4 19.5 7.6v8.8L12 20.6 4.5 16.4V7.6z" />
        <path d="M15.1 9.3a4.15 4.15 0 1 0 0 5.4" strokeWidth={2} />
      </svg>
    );
  }

  // paypal: doppia "P" sfalsata
  return (
    <svg {...common}>
      <path d="M7.4 19.6 9.5 4.4h4.05c2.45 0 3.85 1.35 3.45 3.75-.45 2.7-2.35 4.15-4.95 4.15H9.85l-.75 7.3z" />
      <path d="M11 19.6l1.45-10.1h3.3c2 0 3.15 1.15 2.8 3.15-.4 2.3-1.95 3.45-4.2 3.45h-1.55l-.5 3.5z" strokeWidth={1.8} />
    </svg>
  );
};
