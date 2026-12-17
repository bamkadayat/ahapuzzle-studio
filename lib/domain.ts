/** Shared vocabulary for content. Safe to import from client components. */

export const STATUSES = [
  "IDEA",
  "DRAFT",
  "READY_FOR_REVIEW",
  "APPROVED",
  "SCHEDULED",
  "PUBLISHED",
] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  IDEA: "Idea",
  DRAFT: "Draft",
  READY_FOR_REVIEW: "Needs review",
  APPROVED: "Approved",
  SCHEDULED: "Scheduled",
  PUBLISHED: "Published",
};

export const CATEGORIES = ["VISUAL", "QUIZ", "LOGIC", "OBSERVATION"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  VISUAL: "Visual Puzzles",
  QUIZ: "Quick Quizzes",
  LOGIC: "Logic & Brain Challenges",
  OBSERVATION: "Observation Challenges",
};

export const PUZZLE_TYPES = [
  "MULTIPLE_CHOICE",
  "OPEN_QUESTION",
  "NUMBER_SEQUENCE",
  "SPOT_THE_DIFFERENCE",
  "FIND_THE_OBJECT",
  "COUNTING",
  "RIDDLE",
] as const;
export type PuzzleType = (typeof PUZZLE_TYPES)[number];

export const PUZZLE_TYPE_LABEL: Record<PuzzleType, string> = {
  MULTIPLE_CHOICE: "Multiple choice",
  OPEN_QUESTION: "Open question",
  NUMBER_SEQUENCE: "Number sequence",
  SPOT_THE_DIFFERENCE: "Spot the difference",
  FIND_THE_OBJECT: "Find the object",
  COUNTING: "Counting",
  RIDDLE: "Riddle",
};

export const DIFFICULTIES = ["EASY", "MEDIUM", "HARD"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  EASY: "Easy",
  MEDIUM: "Medium",
  HARD: "Hard",
};

export type ArtKind = "sequence" | "pair" | "count" | "shapes" | "maze" | "question";

export type MediaAsset = {
  id: string;
  fileName: string;
  fileType: string;
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: Date;
  /** Placeholder artwork. Replaced by a stored image URL in Phase 5. */
  art: ArtKind;
  artText?: string;
  usedBy: { id: string; title: string }[];
};

/** `null` means the metric is unavailable. Zero means a real zero. */
export type Metrics = {
  reach: number | null;
  views: number | null;
  reactions: number | null;
  comments: number | null;
  shares: number | null;
};

export type ContentOption = { text: string; isCorrect: boolean };

export type Content = {
  id: string;
  title: string;
  category: Category;
  type: PuzzleType;
  question: string;
  answer: string;
  explanation: string;
  difficulty: Difficulty;
  options: ContentOption[];
  caption: string;
  hashtags: string[];
  status: Status;
  createdAt: Date;
  updatedAt: Date;
  approvedAt: Date | null;
  scheduledAt: Date | null;
  publishedAt: Date | null;
  media: MediaAsset | null;
  metrics: Metrics | null;
};

export type Activity = {
  id: string;
  action: string;
  contentId: string;
  contentTitle: string;
  at: Date;
};

/** Interactions divided by reach. `null` when any part is missing or reach is 0. */
export function engagementRate(m: Metrics): number | null {
  const { reach, reactions, comments, shares } = m;
  if (!reach || reactions === null || comments === null || shares === null) return null;
  return (reactions + comments + shares) / reach;
}

/** Narrow an untrusted string (such as a URL parameter) to a known value. */
export function oneOf<T extends string>(values: readonly T[], input: unknown): T | undefined {
  return values.find((v) => v === input);
}
