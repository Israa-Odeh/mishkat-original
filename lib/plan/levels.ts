export type MemorizationLevel = "half" | "one" | "two" | "four";

/** Pages memorized per meeting for each level. */
export const LEVEL_QUOTA: Record<MemorizationLevel, number> = {
  half: 0.5,
  one: 1,
  two: 2,
  four: 4,
};
