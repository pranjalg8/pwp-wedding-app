// Shared Gemini request settings for the edge functions that call it (kb-chat, budget-review, doc-extract).
// No imports, so the web test suite can run it.
//
// Gemini 2.5 and Gemini 3.x take different thinking settings, and a request with the wrong one is refused with
// 400 INVALID_ARGUMENT:
//  * 2.5 models take a numeric thinkingBudget (0 turns thinking off on Flash).
//  * 3.x and later take a thinkingLevel string ('minimal', 'low', 'medium', 'high'). Thinking cannot be turned off
//    on them, and thinkingBudget: 0 is rejected. 'low' is the one level every 3.x model accepts.
//  * Google recommends leaving temperature at its default (1.0) on 3.x, so it is only set on 2.5.
//
// GEMINI_MODEL picks the model; without it the default below is used. gemini-2.5-flash is no longer offered to new
// API keys, so the default is a 3.x model.

export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

/** True for the 2.x family, which uses thinkingBudget; anything else is treated as 3.x or later. */
export function isLegacyModel(model: string): boolean {
  return /^gemini-(1|2)(\.|-)/.test(model.trim().toLowerCase());
}

/**
 * generationConfig for a model.
 * thinking: how much the model may reason. 'off' is no thinking on 2.5 and the lowest level on 3.x; 'some' is a
 * 1,024-token budget on 2.5 and 'low' on 3.x.
 * maxOutputTokens counts thinking tokens too, so 3.x requests get room for the thinking on top of the answer.
 */
export function generationConfig(
  model: string,
  opts: { thinking: 'off' | 'some'; maxOutputTokens: number; temperature?: number; extra?: Record<string, unknown> },
): Record<string, unknown> {
  const legacy = isLegacyModel(model);
  const cfg: Record<string, unknown> = { ...(opts.extra ?? {}) };
  if (legacy) {
    if (opts.temperature !== undefined) cfg.temperature = opts.temperature;
    cfg.maxOutputTokens = opts.maxOutputTokens;
    cfg.thinkingConfig = { thinkingBudget: opts.thinking === 'off' ? 0 : 1024 };
  } else {
    cfg.maxOutputTokens = opts.maxOutputTokens + (opts.thinking === 'off' ? 1024 : 2048);
    cfg.thinkingConfig = { thinkingLevel: 'low' };
  }
  return cfg;
}

/** The model to call: GEMINI_MODEL when set and not blank, otherwise the default. */
export function pickModel(env: string | undefined | null): string {
  const m = (env ?? '').trim();
  return m || DEFAULT_MODEL;
}
