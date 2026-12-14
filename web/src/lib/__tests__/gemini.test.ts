import { describe, expect, it } from 'vitest';
import { DEFAULT_MODEL, generationConfig, isLegacyModel, pickModel } from '../../../../supabase/functions/_shared/gemini';

describe('Gemini request settings', () => {
  it('defaults to a 3.x model when GEMINI_MODEL is missing or blank', () => {
    expect(pickModel(undefined)).toBe(DEFAULT_MODEL);
    expect(pickModel('  ')).toBe(DEFAULT_MODEL);
    expect(pickModel(' gemini-3.5-flash-lite ')).toBe('gemini-3.5-flash-lite');
    expect(isLegacyModel(DEFAULT_MODEL)).toBe(false);
  });

  it('sends thinkingLevel, never thinkingBudget, and no temperature to 3.x models', () => {
    for (const m of ['gemini-3.5-flash-lite', 'gemini-3-flash-preview', 'gemini-3.1-pro-preview', 'gemini-4-argon']) {
      const cfg = generationConfig(m, { thinking: 'off', maxOutputTokens: 800, temperature: 0.2 });
      expect(cfg.thinkingConfig).toEqual({ thinkingLevel: 'low' });
      expect(cfg).not.toHaveProperty('temperature');
      expect(cfg.maxOutputTokens as number).toBeGreaterThan(800);
    }
  });

  it('keeps the old thinkingBudget and temperature for 2.5 models', () => {
    expect(isLegacyModel('gemini-2.5-flash')).toBe(true);
    expect(generationConfig('gemini-2.5-flash', { thinking: 'off', maxOutputTokens: 800, temperature: 0.2 })).toEqual({
      temperature: 0.2, maxOutputTokens: 800, thinkingConfig: { thinkingBudget: 0 },
    });
    expect(generationConfig('gemini-2.5-flash', { thinking: 'some', maxOutputTokens: 8192, temperature: 0 }).thinkingConfig).toEqual({ thinkingBudget: 1024 });
  });

  it('passes extra settings through', () => {
    const cfg = generationConfig('gemini-3.5-flash-lite', { thinking: 'some', maxOutputTokens: 100, extra: { responseMimeType: 'application/json' } });
    expect(cfg.responseMimeType).toBe('application/json');
  });
});
