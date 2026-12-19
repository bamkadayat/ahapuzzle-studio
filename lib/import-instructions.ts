import { LIMITS, MAX_IMPORT_ITEMS, MAX_OPTIONS } from "./content-limits";
import { CATEGORIES, DIFFICULTIES, PUZZLE_TYPES } from "./domain";

const list = (values: readonly string[]) => values.map((v) => v.toLowerCase()).join(", ");

const EXAMPLE = {
  ahapuzzle: 1,
  items: [
    {
      format: "post",
      language: "en",
      title: "Largest planet",
      category: "quiz",
      type: "multiple_choice",
      difficulty: "easy",
      question: "Which planet is the largest?",
      options: [
        { text: "Mars", correct: false },
        { text: "Jupiter", correct: true },
      ],
      answer: "Jupiter",
      explanation: "Jupiter is more than twice as heavy as all the other planets together.",
      caption: "Do you know this one? Tell us in the comments!",
      hashtags: ["#AhaPuzzle", "#Space"],
    },
    {
      format: "reel",
      language: "no",
      title: "Gåten om ekkoet",
      category: "logic",
      type: "riddle",
      difficulty: "medium",
      question: "Hva svarer på alle språk uten å ha lært noen?",
      answer: "Et ekko",
      explanation: "Et ekko gjentar det du sier, uansett språk.",
      caption: "Klarte du den?",
      hashtags: ["#AhaPuzzle", "#Gåte"],
      script: {
        hook: "Bare de færreste klarer denne!",
        scenes: [
          { narration: "Hva svarer på alle språk uten å ha lært noen?", onScreenText: "Hva er jeg?", visual: "Et fjell i tåke", seconds: 5 },
          { narration: "Et ekko!", onScreenText: "Et ekko", visual: "Lydbølger mellom fjellene", seconds: 3 },
        ],
      },
    },
  ],
};

/** What the admin pastes into ChatGPT once. A test checks that the example can really be imported. */
export const IMPORT_INSTRUCTIONS = `You create puzzle content for AhaPuzzle. When I ask you to send content to Studio, end your answer with one code block in the exact format below. I copy that block into AhaPuzzle Studio.

Rules
- Solve every puzzle yourself before you write the block. Check that it has exactly one right answer.
- Write valid JSON with straight quotes. Use one block with 1 to ${MAX_IMPORT_ITEMS} items, and keep "ahapuzzle": 1 first.
- Don't add other fields. Studio decides what is approved and published.

Fields
Posted on Facebook. Always fill these in, because a post can't be reviewed without them:
- caption: the post text, up to ${LIMITS.caption} characters. Don't give away the answer, and leave the hashtags out.
- hashtags: a list, always with #AhaPuzzle. Only letters, numbers and underscores.

For Studio only, always filled in:
- title: up to ${LIMITS.title} characters. Only I see it.
- format: post or reel
- language: en or no. Write all text of the item in that language.
- category: ${list(CATEGORIES)}
- type: ${list(PUZZLE_TYPES)}
- difficulty: ${list(DIFFICULTIES)}

Optional, never posted. Add them when they help me check the puzzle or reply to comments:
- question: up to ${LIMITS.question} characters
- options: only for multiple_choice. 2 to ${MAX_OPTIONS} options of up to ${LIMITS.option} characters, with exactly one correct.
- answer: up to ${LIMITS.answer} characters
- explanation: up to ${LIMITS.explanation} characters
- script: only for a reel. A hook, and scenes with narration, onScreenText, visual and seconds.

Images and videos are not part of the block. I add them in Studio: a post needs an image, a reel needs a video.

Example
\`\`\`json
${JSON.stringify(EXAMPLE, null, 2)}
\`\`\`
`;
