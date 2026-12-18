/** Shared vocabulary for content. Safe to import from client components. */
import type { ImageRef } from "./images";
import type { VideoRef } from "./videos";

export const STATUSES = [
  "IDEA",
  "DRAFT",
  "READY_FOR_REVIEW",
  "APPROVED",
  "SCHEDULED",
  "PUBLISHED",
] as const;
export type Status = (typeof STATUSES)[number];

/** The steps of the main workflow. Ideas from before the ChatGPT import still work, but aren't offered. */
export const WORKFLOW_STATUSES = STATUSES.filter((s) => s !== "IDEA");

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

export const FORMATS = ["POST", "REEL"] as const;
export type Format = (typeof FORMATS)[number];
export const FORMAT_LABEL: Record<Format, string> = { POST: "Post", REEL: "Reel" };

export const LANGUAGES = ["EN", "NO"] as const;
export type Language = (typeof LANGUAGES)[number];
export const LANGUAGE_LABEL: Record<Language, string> = { EN: "English", NO: "Norwegian" };

/** `null` means the metric is unavailable. Zero means a real zero. */
export type Metrics = {
  reach: number | null;
  views: number | null;
  reactions: number | null;
  comments: number | null;
  shares: number | null;
};

export type ContentOption = { text: string; isCorrect: boolean };

/** `seconds` is null when the length isn't decided. */
export type ReelScene = { narration: string; onScreenText: string; visual: string; seconds: number | null };
export type ReelScript = { hook: string; scenes: ReelScene[] };

/** One line in a list. Lists never load the long text fields. */
export type ContentSummary = {
  id: string;
  title: string;
  category: Category;
  format: Format;
  language: Language;
  status: Status;
  updatedAt: Date;
  image: ImageRef | null;
};

export type Content = ContentSummary & {
  type: PuzzleType;
  question: string;
  answer: string;
  explanation: string;
  difficulty: Difficulty;
  options: ContentOption[];
  /** Only for a reel. */
  script: ReelScript | null;
  /** Only for a reel. */
  video: VideoRef | null;
  caption: string;
  /** Space-separated, each starting with "#". */
  hashtags: string;
  createdAt: Date;
  approvedAt: Date | null;
};

export type CalendarEvent = {
  id: string;
  contentId: string;
  title: string;
  at: Date;
  kind: "scheduled" | "published";
};

export type Activity = {
  id: string;
  action: string;
  /** Null once the content is deleted. The title stays. */
  contentId: string | null;
  contentTitle: string | null;
  createdAt: Date;
};

export type PublishedPost = {
  id: string;
  contentId: string;
  title: string;
  publishedAt: Date;
  metrics: Metrics | null;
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
