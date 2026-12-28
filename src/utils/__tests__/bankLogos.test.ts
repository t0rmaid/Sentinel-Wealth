import { describe, expect, it } from 'vitest';
import { BANK_INSTITUTION_OPTIONS, resolveBankLogoId } from '../bankLogos';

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
