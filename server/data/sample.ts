import type {
  Activity,
  ArtKind,
  Category,
  Content,
  Difficulty,
  MediaAsset,
  Metrics,
  PuzzleType,
  Status,
} from "@/lib/domain";

/**
 * Phase 2 sample data. Phase 3 replaces this file with Prisma queries.
 * Dates are relative to `now`, so the dashboard always looks current.
 */
type Row = [
  title: string,
  category: Category,
  type: PuzzleType,
  status: Status,
  difficulty: Difficulty,
  question: string,
  answer: string,
  explanation: string,
  art?: ArtKind,
  artText?: string,
  options?: string[],
];

// 14 visual, 11 quiz, 9 logic, 8 observation.
// 3 ideas, 9 drafts, 5 to review, 8 approved, 7 scheduled, 10 published.
const ROWS: Row[] = [
  ["Which shape completes the pattern?", "VISUAL", "MULTIPLE_CHOICE", "READY_FOR_REVIEW", "MEDIUM", "Circle, square, triangle, circle, square… what comes next?", "Triangle", "The three shapes repeat in the same order.", "shapes", undefined, ["Triangle", "Circle", "Square", "Star"]],
  ["Find the 3 differences", "OBSERVATION", "SPOT_THE_DIFFERENCE", "DRAFT", "EASY", "Can you spot all 3 differences between the two pictures?", "Left eye, wing spot and branch leaf", "Compare one small area at a time.", "pair"],
  ["What is the fastest land animal?", "QUIZ", "MULTIPLE_CHOICE", "APPROVED", "EASY", "Which animal runs the fastest on land?", "Cheetah", "Cheetahs can reach roughly 100 km/h in short bursts.", "question", "Fastest?", ["Cheetah", "Lion", "Horse", "Greyhound"]],
  ["What is the next number?", "LOGIC", "NUMBER_SEQUENCE", "SCHEDULED", "EASY", "2, 4, 8, 16, ?", "32", "Each number is double the one before it.", "sequence", "2, 4, 8, 16, ?"],
  ["How many squares can you see?", "VISUAL", "COUNTING", "PUBLISHED", "HARD", "How many squares are in a 3 × 3 grid?", "14", "There are 9 small squares, 4 medium squares and 1 large square.", "count", "3 × 3"],
  ["Which planet is the largest?", "QUIZ", "MULTIPLE_CHOICE", "PUBLISHED", "EASY", "Which planet in our solar system is the largest?", "Jupiter", "Jupiter has more than twice the mass of all the other planets combined.", "question", "Largest?", ["Jupiter", "Saturn", "Earth", "Neptune"]],
  ["Two doors, one question", "LOGIC", "RIDDLE", "READY_FOR_REVIEW", "HARD", "One guard always lies and one always tells the truth. What single question finds the safe door?", "Ask either guard which door the other would call safe, then pick the opposite.", "Both guards point to the wrong door, so the other one is safe.", "maze"],
  ["Find the hidden key", "OBSERVATION", "FIND_THE_OBJECT", "SCHEDULED", "MEDIUM", "A key is hiding in this picture. Can you find it?", "Beside the bottom-right corner", "Scan the picture row by row.", "maze"],
  ["Count the triangles", "VISUAL", "COUNTING", "APPROVED", "MEDIUM", "A triangle is split by two lines from its top corner. How many triangles are there?", "6", "There are 3 single triangles, 2 made from pairs and 1 large one.", "shapes"],
  ["How many bones are in an adult body?", "QUIZ", "MULTIPLE_CHOICE", "SCHEDULED", "MEDIUM", "How many bones does an adult human usually have?", "206", "Babies have more bones, and some of them fuse during growth.", "question", "206?", ["206", "186", "226", "300"]],
  ["The missing number", "LOGIC", "NUMBER_SEQUENCE", "PUBLISHED", "MEDIUM", "1, 1, 2, 3, 5, 8, ?", "13", "Each number is the sum of the two before it.", "sequence", "1, 1, 2, 3, 5, 8, ?"],
  ["Spot the odd one out", "OBSERVATION", "FIND_THE_OBJECT", "APPROVED", "EASY", "One shape is different from the rest. Which one?", "The second shape in the third row", "It is turned the other way.", "count"],
  ["Which line is longer?", "VISUAL", "MULTIPLE_CHOICE", "PUBLISHED", "EASY", "Which of the two lines is longer?", "They are the same length", "The arrowheads trick your eyes. This is the Müller-Lyer illusion.", "pair", undefined, ["They are the same", "The top line", "The bottom line"]],
  ["What has keys but opens no locks?", "LOGIC", "RIDDLE", "APPROVED", "EASY", "I have keys but I cannot open a single lock. What am I?", "A piano", "A piano has musical keys.", "question", "What am I?"],
  ["Complete the mirror image", "VISUAL", "MULTIPLE_CHOICE", "SCHEDULED", "MEDIUM", "Which picture is the correct mirror image?", "Picture B", "Left and right swap in a mirror. Top and bottom stay the same.", "pair", undefined, ["Picture A", "Picture B", "Picture C"]],
  ["Which ocean is the largest?", "QUIZ", "MULTIPLE_CHOICE", "APPROVED", "EASY", "Which is the largest ocean on Earth?", "The Pacific Ocean", "It covers about a third of the planet's surface.", "question", "Largest?", ["Pacific", "Atlantic", "Indian", "Arctic"]],
  ["Rotate the cube", "VISUAL", "MULTIPLE_CHOICE", "DRAFT", "HARD", "Which cube matches the unfolded pattern?", "Cube C", "Follow the two faces that share an edge.", "shapes", undefined, ["Cube A", "Cube B", "Cube C"]],
  ["Find the matching pair", "OBSERVATION", "FIND_THE_OBJECT", "PUBLISHED", "MEDIUM", "Only two of these cards are identical. Which two?", "The first and the sixth", "Check the corner marks first.", "count"],
  ["Move one matchstick", "VISUAL", "OPEN_QUESTION", "SCHEDULED", "HARD", "Move one matchstick to make it true: 6 + 4 = 4", "0 + 4 = 4", "Move the middle stick of the 6 to turn it into a 0.", "sequence", "6 + 4 = 4"],
  ["How many continents are there?", "QUIZ", "MULTIPLE_CHOICE", "PUBLISHED", "EASY", "How many continents are there in the seven-continent model?", "7", "Some countries teach models with five or six.", "question", "How many?", ["7", "5", "6", "8"]],
  ["The bat and the ball", "LOGIC", "OPEN_QUESTION", "PUBLISHED", "MEDIUM", "A bat and a ball cost $1.10. The bat costs $1 more than the ball. What does the ball cost?", "$0.05", "The bat costs $1.05, which is exactly $1 more.", "question", "$1.10"],
  ["Which path leads home?", "VISUAL", "MULTIPLE_CHOICE", "APPROVED", "EASY", "Only one path leads to the house. Which one?", "Path 2", "Start at the house and trace backwards.", "maze", undefined, ["Path 1", "Path 2", "Path 3"]],
  ["Find the 5 hidden stars", "OBSERVATION", "FIND_THE_OBJECT", "READY_FOR_REVIEW", "MEDIUM", "Five stars are hiding here. How many can you find?", "All five are near the edges", "Look at the border before the centre.", "shapes"],
  ["What is the chemical symbol for gold?", "QUIZ", "MULTIPLE_CHOICE", "SCHEDULED", "MEDIUM", "What is the chemical symbol for gold?", "Au", "It comes from the Latin word aurum.", "question", "Gold = ?", ["Au", "Ag", "Go", "Gd"]],
  ["Which piece fits?", "VISUAL", "MULTIPLE_CHOICE", "PUBLISHED", "EASY", "Which puzzle piece fits the gap?", "Piece A", "Match the tabs and the slots.", "shapes", undefined, ["Piece A", "Piece B", "Piece C"]],
  ["Three light switches", "LOGIC", "RIDDLE", "DRAFT", "HARD", "Three switches control one bulb in another room. You can enter once. How do you find the right switch?", "Turn one on for a while, switch it off, turn on another, then check the bulb for heat.", "A warm bulb that is off belongs to the first switch.", "question", "1 · 2 · 3"],
  ["How many legs does a spider have?", "QUIZ", "MULTIPLE_CHOICE", "DRAFT", "EASY", "How many legs does a spider have?", "8", "Insects have 6 legs. Spiders are arachnids.", undefined, undefined, ["8", "6", "10", "12"]],
  ["Spot the changed tile", "OBSERVATION", "SPOT_THE_DIFFERENCE", "DRAFT", "MEDIUM", "One tile changed between the two pictures. Which one?", "Third row, second tile", "The shade is slightly lighter.", "pair"],
  ["Count the circles", "VISUAL", "COUNTING", "DRAFT", "EASY", "How many circles are in the picture?", "12", "Count one row at a time.", "count", "How many?"],
  ["Which month has 28 days?", "LOGIC", "RIDDLE", "PUBLISHED", "EASY", "Which months have 28 days?", "All of them", "Every month has at least 28 days.", "question", "28 days?"],
  ["Which language has the most native speakers?", "QUIZ", "MULTIPLE_CHOICE", "READY_FOR_REVIEW", "MEDIUM", "Which language has the most native speakers?", "Mandarin Chinese", "English has more speakers in total when second-language speakers are counted.", "question", "Hello?", ["Mandarin Chinese", "English", "Spanish", "Hindi"]],
  ["The overlapping rings", "VISUAL", "COUNTING", "DRAFT", "MEDIUM", "How many areas do three overlapping rings make?", "7", "Count each single, double and triple overlap.", "count"],
  ["What comes after Z?", "LOGIC", "NUMBER_SEQUENCE", "APPROVED", "MEDIUM", "Z, X, V, T, ?", "R", "The letters go backwards and skip one each time.", "sequence", "Z, X, V, T, ?"],
  ["Find the hidden cat", "OBSERVATION", "FIND_THE_OBJECT", "SCHEDULED", "EASY", "A cat is hiding among the leaves. Can you see it?", "In the top-left corner", "Look for the ears.", "maze"],
  ["Which country has the most time zones?", "QUIZ", "MULTIPLE_CHOICE", "DRAFT", "HARD", "Which country uses the most time zones, including overseas territories?", "France", "Its overseas territories bring the total to 12.", undefined, undefined, ["France", "Russia", "United States", "Australia"]],
  ["Same colour or different?", "VISUAL", "OPEN_QUESTION", "READY_FOR_REVIEW", "MEDIUM", "Are squares A and B the same shade?", "Yes", "The shadow makes one look lighter. This is the checker shadow illusion.", "pair"],
  ["Tall glass, wide glass", "VISUAL", "OPEN_QUESTION", "IDEA", "EASY", "Which glass holds more water?", "", "", undefined],
  ["How long is a light-year?", "QUIZ", "OPEN_QUESTION", "IDEA", "MEDIUM", "Is a light-year a measure of time or distance?", "Distance", "", undefined],
  ["River crossing puzzle", "LOGIC", "RIDDLE", "IDEA", "HARD", "A fox, a goose and a bag of grain must cross a river.", "", "", undefined],
  ["Find the misprinted card", "OBSERVATION", "FIND_THE_OBJECT", "APPROVED", "HARD", "One playing card has a printing mistake. Which one?", "The seven with eight symbols", "Count the symbols on each card.", "count"],
  ["Which shape is impossible?", "VISUAL", "MULTIPLE_CHOICE", "PUBLISHED", "HARD", "Which of these shapes could not exist in real life?", "Shape C", "Its corners cannot all meet. It is a Penrose triangle.", "shapes", undefined, ["Shape A", "Shape B", "Shape C"]],
  ["Which metal is liquid at room temperature?", "QUIZ", "MULTIPLE_CHOICE", "DRAFT", "EASY", "Which metal is liquid at room temperature?", "Mercury", "Mercury melts at about −39 °C.", "question", "Liquid?", ["Mercury", "Iron", "Copper", "Silver"]],
];

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SCHEDULE_OFFSETS = [1, 3, 5, 8, 11, 14, 18];
const PUBLISH_OFFSETS = [1, 3, 6, 9, 12, 16, 20, 25, 31, 38];
// One row has no data yet, one has partial data, and one has a true zero.
const METRICS: (Metrics | null)[] = [
  null,
  { reach: 1840, views: 2310, reactions: 96, comments: 41, shares: null },
  { reach: 2650, views: 3480, reactions: 187, comments: 92, shares: 34 },
  { reach: 1420, views: 1790, reactions: 73, comments: 0, shares: 9 },
  { reach: 3910, views: 5240, reactions: 312, comments: 148, shares: 77 },
  { reach: 2080, views: 2660, reactions: 121, comments: 37, shares: 18 },
  { reach: 4720, views: 6350, reactions: 398, comments: 231, shares: 104 },
  { reach: 1670, views: 2040, reactions: 88, comments: 29, shares: 11 },
  { reach: 2940, views: 3820, reactions: 204, comments: 83, shares: 41 },
  { reach: 2210, views: 2890, reactions: 139, comments: 52, shares: 23 },
];
const TAG: Record<Category, string> = {
  VISUAL: "#VisualPuzzle",
  QUIZ: "#QuickQuiz",
  LOGIC: "#BrainTeaser",
  OBSERVATION: "#SpotIt",
};

export type SampleData = { contents: Content[]; media: MediaAsset[]; activity: Activity[] };

export function buildSampleData(now: Date): SampleData {
  // Whole hours keep the sample posting times tidy.
  const base = Math.floor(now.getTime() / HOUR) * HOUR;
  let scheduled = 0;
  let published = 0;
  const media: MediaAsset[] = [];

  const contents = ROWS.map((row, i): Content => {
    const [title, category, type, status, difficulty, question, answer, explanation, art, artText, options] = row;
    const id = `sample-${i + 1}`;
    const publishedAt = status === "PUBLISHED" ? new Date(base - PUBLISH_OFFSETS[published] * DAY) : null;
    const metrics = status === "PUBLISHED" ? METRICS[published++] : null;
    const scheduledAt = status === "SCHEDULED" ? new Date(base + SCHEDULE_OFFSETS[scheduled++] * DAY) : null;
    const updatedAt = publishedAt ?? new Date(base - i * 9 * HOUR);
    const approved = ["APPROVED", "SCHEDULED", "PUBLISHED"].includes(status);

    let asset: MediaAsset | null = null;
    if (art) {
      asset = {
        id: `media-${i + 1}`,
        fileName: `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.png`,
        fileType: "image/png",
        width: 1080,
        height: i % 3 === 0 ? 1350 : 1080,
        sizeBytes: 240_000 + ((i * 73_000) % 900_000),
        createdAt: new Date(updatedAt.getTime() - 2 * DAY),
        art,
        artText,
        usedBy: [{ id, title }],
      };
      media.push(asset);
    }

    return {
      id,
      title,
      category,
      type,
      question,
      answer,
      explanation,
      difficulty,
      options: (options ?? []).map((text) => ({
        text,
        isCorrect: text === answer || answer.includes(text),
      })),
      caption: status === "IDEA" ? "" : `${question}\n\nShare your answer in the comments! 👇`,
      hashtags: status === "IDEA" ? [] : ["#AhaPuzzle", TAG[category], "#ThinkSolveHaveFun"],
      status,
      createdAt: new Date(updatedAt.getTime() - 4 * DAY),
      updatedAt,
      approvedAt: approved ? new Date(updatedAt.getTime() - DAY / 2) : null,
      scheduledAt,
      publishedAt,
      media: asset,
      metrics,
    };
  });

  // Two unused images, so the "unused" filter has something to show.
  for (const [n, art] of (["shapes", "count"] as const).entries()) {
    media.push({
      id: `media-unused-${n + 1}`,
      fileName: `spare-background-${n + 1}.png`,
      fileType: "image/png",
      width: 1080,
      height: 1080,
      sizeBytes: 310_000 + n * 45_000,
      createdAt: new Date(base - (n + 3) * DAY),
      art,
      usedBy: [],
    });
  }

  const VERB: Record<Status, string> = {
    IDEA: "Idea added",
    DRAFT: "Draft saved",
    READY_FOR_REVIEW: "Sent for review",
    APPROVED: "Approved",
    SCHEDULED: "Scheduled",
    PUBLISHED: "Marked as published",
  };
  const activity = [...contents]
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .map((c) => ({ id: `activity-${c.id}`, action: VERB[c.status], contentId: c.id, contentTitle: c.title, at: c.updatedAt }));

  return { contents, media, activity };
}
