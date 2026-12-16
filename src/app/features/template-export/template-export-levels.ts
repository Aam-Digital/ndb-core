/**
 * Maximum number of levels of related records (in a hierarchy) or linked records loaded for a template.
 */
export const MAX_LEVELS = 5;

/**
 * A number of levels within the supported range (1 to {@link MAX_LEVELS}).
 */
export function clampLevels(value: unknown): number {
  const levels = Math.floor(Number(value));
  if (!Number.isFinite(levels)) {
    return 1;
  }
  return Math.min(Math.max(levels, 1), MAX_LEVELS);
}
