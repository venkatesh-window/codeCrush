/**
 * CodeCrush Platform Bridge Stub (Phase 1)
 *
 * Intentionally inactive in Phase 1. Phase 2 will register content script listeners
 * for accepted submission events on supported competitive programming platforms.
 */
export const PHASE_1_EXTENSION_STATUS = 'FOUNDATION_ONLY' as const;

if (typeof globalThis !== 'undefined') {
  (globalThis as Record<string, unknown>)['__CODECRUSH_PHASE_1__'] = PHASE_1_EXTENSION_STATUS;
}
