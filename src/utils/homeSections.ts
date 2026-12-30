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
};

export function normalizeHomeSectionLabel(id: HomeSectionId, label: string): string {
  return CANONICAL_HOME_SECTION_LABELS[id] ?? label;
}

export function normalizeHomeSections<T extends HomeSectionLike>(sections: T[]): T[] {
  return sections.map((section) => {
    const label = normalizeHomeSectionLabel(section.id, section.label);
    return label === section.label ? section : { ...section, label };
  });
}
