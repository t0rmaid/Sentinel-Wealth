import React from 'react';

export type AmountDisplayMode = 'standard' | 'led';

export const AMOUNT_DISPLAY_MODE_KEY = 'pw_amount_display_mode_v1';

export function loadAmountDisplayMode(): AmountDisplayMode {
  try {
    return window.localStorage.getItem(AMOUNT_DISPLAY_MODE_KEY) === 'led' ? 'led' : 'standard';
  } catch {
    return 'standard';
  }
}

export function saveAmountDisplayMode(mode: AmountDisplayMode): void {
  try {
    window.localStorage.setItem(AMOUNT_DISPLAY_MODE_KEY, mode);
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

const FONT_5X7: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ',': ['00000', '00000', '00000', '00000', '00110', '00100', '01000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '00110', '00110'],
};

interface LedAmountDisplayProps {
  /** Stringa visualizzata (es. "48,50" oppure "" per placeholder "0,00"). */
  value: string;
  color: string;
}

/**
 * Display numerico LED dot-matrix 5×7 in SVG puro (zero font esterni).
 * Usato esclusivamente dentro il campo Importo di QuickAddModal quando
 * l'utente attiva "Retro LED" in Impostazioni → Generale → Aspetto.
 */
export const LedAmountDisplay: React.FC<LedAmountDisplayProps> = ({ value, color }) => {
  const isPlaceholder = !value;
  const text = (value || '0,00').replace(/[^0-9.,]/g, '') || '0,00';
  const dotR = 2.05;
  const step = 5.0;
  const charGap = 5.2;

  const dots: React.ReactNode[] = [];
  let cursorX = 0;

  text.split('').forEach((ch, idx) => {
    const glyph = FONT_5X7[ch];
    if (!glyph) return;
    const isPunct = ch === ',' || ch === '.';
    const cols = isPunct ? 3 : 5;
    const startCol = isPunct ? 1 : 0;
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = glyph[r][startCol + c] === '1';
        const cx = cursorX + c * step + dotR;
        const cy = r * step + dotR;
        if (lit) {
          dots.push(
            <circle
              key={`${idx}-${r}-${c}`}
              cx={cx}
              cy={cy}
              r={dotR}
              fill={color}
              opacity={isPlaceholder ? 0.42 : 1}
              style={
                isPlaceholder
                  ? undefined
                  : { filter: `drop-shadow(0 0 2.2px ${color})` }
              }
            />
          );
        } else {
          dots.push(
            <circle
              key={`${idx}-${r}-${c}`}
              cx={cx}
              cy={cy}
              r={dotR * 0.8}
              fill="rgba(255,255,255,0.06)"
            />
          );
        }
      }
    }
    cursorX += cols * step + charGap;
  });

  const totalW = Math.max(cursorX - charGap, 20);
  const totalH = 7 * step;

  return (
    <svg
      viewBox={`0 0 ${totalW} ${totalH}`}
      className="pointer-events-none h-[30px] max-w-full"
      preserveAspectRatio="xMinYMid meet"
      aria-hidden="true"
    >
      {dots}
    </svg>
  );
};
