import React from 'react';

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * ADR-050: evita che un errore di render (es. dati importati anomali in una
 * modale) lasci l'app su una schermata nera. Mostra un fallback leggibile;
 * i dati locali non vengono toccati.
 */
export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error && error.message ? error.message : 'Errore imprevisto',
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('App render error:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        className="flex min-h-screen w-full items-center justify-center p-4"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      >
        <div
          className="w-full max-w-[420px] rounded-[22px] p-6"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
          }}
        >
          <h1 className="text-[18px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            Qualcosa è andato storto
          </h1>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            L’app ha incontrato un errore imprevisto. I dati salvati non sono stati modificati.
          </p>
          {this.state.message && (
            <div
              role="alert"
              className="mt-3 rounded-xl px-3 py-2 text-xs break-words"
              style={{
                backgroundColor: 'var(--semantic-negative-soft)',
                color: 'var(--semantic-negative)',
              }}
            >
              {this.state.message}
            </div>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="m3-pressable mt-5 inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl px-4 py-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
          >
            Ricarica app
          </button>
        </div>
      </div>
    );
  }
}
