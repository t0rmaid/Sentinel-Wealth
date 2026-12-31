import type { HomeSectionId } from '../types';

export interface HomeSectionLike {
  id: HomeSectionId;
  label: string;
  enabled: boolean;
}

/**
 * ADR-088: etichette canoniche delle sezioni Home. I vault esistenti possono
 * contenere la vecchia etichetta "Grafico patrimonio": viene normalizzata in lettura.
 */
const CANONICAL_HOME_SECTION_LABELS: Partial<Record<HomeSectionId, string>> = {
  chart: 'Grafico',
  heatmap: 'Heat Map 12M',
  monthCashflow: 'Flusso Mensile',
};

export function normalizeHomeSectionLabel(id: HomeSectionId, label: string): string {
  return CANONICAL_HOME_SECTION_LABELS[id] ?? label;
}

export function normalizeHomeSections<T extends HomeSectionLike>(sections: T[]): T[] {
  const normalized = sections.map((section) => {
    const label = normalizeHomeSectionLabel(section.id, section.label);
    return label === section.label ? section : { ...section, label };
  });
  // Aggiunge la nuova sezione opzionale Heat map ai vault salvati in precedenza (OFF di default).
  if (!normalized.some((s) => s.id === 'heatmap')) {
    const chartIdx = normalized.findIndex((s) => s.id === 'chart');
    const heatmapItem = { id: 'heatmap', label: 'Heat Map 12M', enabled: false } as T;
    if (chartIdx >= 0) {
      normalized.splice(chartIdx + 1, 0, heatmapItem);
    } else {
      normalized.push(heatmapItem);
    }
  }
  // Aggiunge la nuova sezione opzionale Flusso Mensile ai vault salvati in precedenza (OFF di default).
  if (!normalized.some((s) => s.id === 'monthCashflow')) {
    const compareIdx = normalized.findIndex((s) => s.id === 'monthCompare');
    const cashflowItem = { id: 'monthCashflow', label: 'Flusso Mensile', enabled: false } as T;
    if (compareIdx >= 0) {
      normalized.splice(compareIdx, 0, cashflowItem);
    } else {
      normalized.push(cashflowItem);
    }
  }
  return normalized;
}
