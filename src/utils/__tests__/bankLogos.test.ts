import { describe, expect, it } from 'vitest';
import {
  BANK_INSTITUTION_OPTIONS,
  BANK_LOGO_LABELS,
  normalizeBrokerLabel,
  normalizeInstitutionLabel,
  resolveBankLogoId,
} from '../bankLogos';

describe('loghi istituti Crypto.com e PayPal (v1.6.9)', () => {
  it('riconosce Crypto.com e PayPal ignorando maiuscole, spazi e punteggiatura', () => {
    expect(resolveBankLogoId('Crypto.com')).toBe('cryptocom');
    expect(resolveBankLogoId('crypto com')).toBe('cryptocom');
    expect(resolveBankLogoId('CRYPTO')).toBe('cryptocom');
    expect(resolveBankLogoId('PayPal')).toBe('paypal');
    expect(resolveBankLogoId('pay pal')).toBe('paypal');
  });

  it('espone Crypto.com e PayPal tra i suggerimenti Banca / Istituto', () => {
    expect(BANK_INSTITUTION_OPTIONS).toContain('Crypto.com');
    expect(BANK_INSTITUTION_OPTIONS).toContain('PayPal');
  });

  it('non riconosce stringhe vuote o istituti sconosciuti', () => {
    expect(resolveBankLogoId('')).toBeNull();
    expect(resolveBankLogoId('   ')).toBeNull();
    expect(resolveBankLogoId('Banca Sconosciuta')).toBeNull();
  });
});

describe('rinomina istituti e alias storici (v1.8.18)', () => {
  it('usa i nomi ufficiali buddy UniCredit e Directa SIM', () => {
    expect(BANK_LOGO_LABELS.buddybank).toBe('buddy UniCredit');
    expect(BANK_LOGO_LABELS.directa).toBe('Directa SIM');
  });

  it('espone le opzioni in ordine alfabetico italiano', () => {
    expect(BANK_INSTITUTION_OPTIONS).toEqual([
      'BPER',
      'buddy UniCredit',
      'Crypto.com',
      'Directa SIM',
      'PayPal',
      'Revolut',
    ]);
  });

  it('riconosce sia i vecchi sia i nuovi nomi ai fini del logo', () => {
    expect(resolveBankLogoId('Buddybank')).toBe('buddybank');
    expect(resolveBankLogoId('Buddy Bank')).toBe('buddybank');
    expect(resolveBankLogoId('buddy UniCredit')).toBe('buddybank');
    expect(resolveBankLogoId('buddyunicredit')).toBe('buddybank');
    expect(resolveBankLogoId('Directa')).toBe('directa');
    expect(resolveBankLogoId('Directa SIM')).toBe('directa');
  });

  it('normalizza in visualizzazione solo alias esatti', () => {
    expect(normalizeInstitutionLabel('Buddybank')).toBe('buddy UniCredit');
    expect(normalizeInstitutionLabel('Buddy Bank')).toBe('buddy UniCredit');
    expect(normalizeInstitutionLabel('  directa  ')).toBe('Directa SIM');
    expect(normalizeInstitutionLabel('Directa Investimenti')).toBe('Directa Investimenti');
    expect(normalizeInstitutionLabel('Buddybank Business')).toBe('Buddybank Business');
    expect(normalizeInstitutionLabel('Fineco')).toBe('Fineco');
    expect(normalizeInstitutionLabel('')).toBe('');
    expect(normalizeInstitutionLabel(undefined)).toBe('');
    expect(normalizeBrokerLabel('Directa')).toBe('Directa SIM');
  });
});
