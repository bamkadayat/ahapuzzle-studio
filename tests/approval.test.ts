import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { STATUSES, type Status } from "@/lib/domain";
import { APPROVAL_STEPS, missingForReview } from "@/lib/workflow";
import { getContent, listContentActivity } from "@/server/content/queries";
import { takeStep, updateContent } from "@/server/content/service";
import { createTestDb } from "./test-db";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => void (t = await createTestDb()));
afterAll(() => t.close());
beforeEach(async () => void (await t.prisma.content.deleteMany()));

const finished = { title: "Riddle", category: "LOGIC", type: "RIDDLE", question: "What has keys?", answer: "A piano", caption: "Can you solve it?", hashtags: "#AhaPuzzle" } as const;
const add = (status: Status, change: object = {}) =>
  t.prisma.content.create({ data: { ...finished, status, approvedAt: status === "APPROVED" ? new Date() : null, ...change } });
const load = async (id: string) => (await getContent(t.prisma, id))!;
const actions = async (id: string) => (await listContentActivity(t.prisma, id)).map((a) => a.action);

describe("approval steps", () => {
  it("goes from idea to approved, records each step and the approval time", async () => {
    const { id } = await add("IDEA");
    const start = Date.now();
    for (const to of APPROVAL_STEPS) expect(await takeStep(t.prisma, { id, version: (await load(id)).updatedAt, to })).toBeNull();
    const content = await load(id);
    expect(content.status).toBe("APPROVED");
    expect(content.approvedAt!.getTime()).toBeGreaterThanOrEqual(start);
    expect((await actions(id)).sort()).toEqual(["Approved", "Draft started", "Sent for review"]);
  });

  it("allows only these steps, from every status", async () => {
    const worked: string[] = [];
    for (const from of STATUSES)
      for (const to of APPROVAL_STEPS) {
        const { id, updatedAt: version } = await add(from);
        const result = await takeStep(t.prisma, { id, version, to });
        if (result === null) worked.push(`${from} > ${to}`);
        else {
          expect(result).toBe("not-allowed");
          expect((await load(id)).status).toBe(from);
          expect(await actions(id)).toEqual([]);
        }
      }
    expect(worked).toEqual(["IDEA > DRAFT", "DRAFT > READY_FOR_REVIEW", "READY_FOR_REVIEW > DRAFT", "READY_FOR_REVIEW > APPROVED", "APPROVED > DRAFT"]);
  });

  it("clears the approval time when approved content returns to draft", async () => {
    const { id, updatedAt: version } = await add("APPROVED");
    expect(await takeStep(t.prisma, { id, version, to: "DRAFT" })).toBeNull();
    expect(await load(id)).toMatchObject({ status: "DRAFT", approvedAt: null });
  });

  it("refuses unfinished content, also when it became unfinished during review", async () => {
    for (const [from, to] of [["DRAFT", "READY_FOR_REVIEW"], ["READY_FOR_REVIEW", "APPROVED"]] as const) {
      const { id, updatedAt: version } = await add(from, { answer: "", caption: "", hashtags: "" });
      // The answer isn't posted, so it isn't required.
      expect(await takeStep(t.prisma, { id, version, to })).toEqual({ missing: ["a caption", "hashtags"] });
      expect((await load(id)).status).toBe(from);
    }
  });

  it("never approves text that changed after it was opened", async () => {
    const { id, updatedAt: version } = await add("READY_FOR_REVIEW");
    const { category, type, question, answer } = finished;
    const content = { title: "Riddle", category, type, question, answer, caption: "Different", explanation: "", format: "POST", language: "EN", script: null, difficulty: "EASY", hashtags: "", imageId: null, videoId: null, options: [] } as const;
    expect(await updateContent(t.prisma, { id, version, content: { ...content, options: [] } })).toBeNull();
    expect(await takeStep(t.prisma, { id, version, to: "APPROVED" })).toBe("changed");
    expect((await load(id)).status).toBe("READY_FOR_REVIEW");
  });

  it("approves once when asked several times at the same time", async () => {
    const { id, updatedAt: version } = await add("READY_FOR_REVIEW");
    const results = await Promise.all([1, 2, 3, 4].map(() => takeStep(t.prisma, { id, version, to: "APPROVED" })));
    expect(results.filter((r) => r === null)).toHaveLength(1);
    expect(await actions(id)).toEqual(["Approved"]);
  });

  it("reports content that doesn't exist", async () => {
    expect(await takeStep(t.prisma, { id: "nope", version: new Date(), to: "DRAFT" })).toBe("missing");
  });
});

describe("what content needs", () => {
  const base = { ...finished, format: "POST" as const, script: null, options: [], image: null, video: null };
  const image = { id: "i", url: "", fileName: "", width: 1, height: 1 };
  const option = { text: "a", isCorrect: true };
  it("asks a Reel only for its video, caption and hashtags: the script is optional", () => {
    const video = { id: "v", url: "u", fileName: "r.mp4", width: 720, height: 1280, durationMs: 8000, sizeBytes: 1 };
    expect(missingForReview({ ...base, format: "REEL" as const, video, question: "" })).toEqual([]);
    expect(missingForReview({ ...base, format: "REEL" })).toEqual(["a video"]);
    expect(missingForReview({ ...base, format: "REEL", video, caption: "", hashtags: " " })).toEqual(["a caption", "hashtags"]);
  });

  it("asks a post for an image, caption and hashtags, and nothing that isn't posted", () => {
    expect(missingForReview({ ...base, image, question: "" })).toEqual([]);
    expect(missingForReview({ ...base, image, type: "MULTIPLE_CHOICE", options: [] })).toEqual([]);
    expect(missingForReview({ ...base, question: "" })).toEqual(["an image"]);
    expect(missingForReview({ ...base, image, caption: "", hashtags: "" })).toEqual(["a caption", "hashtags"]);
  });

  it("without an image, posts the question, so it needs one, with options for multiple choice", () => {
    expect(missingForReview(base)).toEqual([]);
    expect(missingForReview({ ...base, type: "MULTIPLE_CHOICE", options: [option] })).toEqual(["at least two options"]);
    expect(missingForReview({ ...base, type: "MULTIPLE_CHOICE", options: [option, { text: " ", isCorrect: false }] })).toEqual(["at least two options"]);
    expect(missingForReview({ ...base, type: "MULTIPLE_CHOICE", options: [option, option] })).toEqual([]);
  });
});
