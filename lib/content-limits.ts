/** Longest text each field accepts. Used by the form and checked again on the server. */
export const LIMITS = {
  title: 120,
  question: 500,
  option: 120,
  answer: 300,
  explanation: 1000,
  caption: 2200,
  hashtags: 300,
} as const;

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;
