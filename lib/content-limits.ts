/** Longest text each field accepts. Used by the form and checked again on the server. */
export const LIMITS = {
  title: 120,
  question: 500,
  option: 120,
  answer: 300,
  explanation: 1000,
  caption: 2200,
  hashtags: 300,
  hook: 300,
  narration: 1000,
  onScreenText: 300,
  visual: 1000,
} as const;

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;
export const MAX_SCENES = 30;
export const MAX_SCENE_SECONDS = 600;

export const MAX_IMPORT_ITEMS = 20;
/** Characters in one paste. */
export const MAX_IMPORT_LENGTH = 200_000;
