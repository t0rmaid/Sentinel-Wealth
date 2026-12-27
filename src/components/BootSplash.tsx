import React, { useEffect, useState } from 'react';
import { BRAND } from '../config/brand';

/**
 * Splash di avvio coerente con quello nativo: appare solo se l'apertura del
 * database supera ~140ms, evitando il flash del messaggio di caricamento.
 */
export const BootSplash: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setVisible(true), 140);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div
      className="flex min-h-full w-full flex-col items-center justify-center px-6"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
      role="status"
      aria-live="polite"
      aria-label="Apertura database locale"
      data-boot-splash
    >
      {visible && (
        <div className="boot-splash-enter flex flex-col items-center gap-4" data-boot-splash-content>
          <img
            src={BRAND.logoUrl}
            alt=""
            aria-hidden="true"
            className="h-16 w-16 object-contain"
            draggable={false}
          />
          <div className="text-center">
            <div
              className="text-[17px] font-semibold tracking-[0.16em] uppercase"
              style={{ color: 'var(--text-primary)' }}
            >
              {BRAND.name}
            </div>
            <div className="mt-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              Apertura dati locali…
            </div>
          </div>
          <div
            aria-hidden="true"
            className="mt-1 h-[3px] w-36 overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--bg-elevated)' }}
          >
            <div
              className="boot-progress-bar h-full w-1/2 rounded-full"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            />
          </div>
        </div>
      )}
      <span className="sr-only">Apertura database locale in corso…</span>
    </div>
  );
};
