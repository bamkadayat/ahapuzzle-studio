import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { reelProblems } from "@/lib/videos";
import { ContentInput } from "@/server/content/input";
import { getContent, listForReview } from "@/server/content/queries";
import { createContent, takeStep, updateContent } from "@/server/content/service";
import { getImage, listImageChoices, listImages, listVideos } from "@/server/media/queries";
import { deleteImage, saveImage, saveVideo } from "@/server/media/service";
import { allowVideoUpload, STORAGE_KEY } from "@/server/media/storage";
import { createTestDb } from "./test-db";

let t: Awaited<ReturnType<typeof createTestDb>>;
const answer = vi.fn<(url: string, init?: RequestInit) => Response>();
const json = (body: object, status = 200) => Response.json(body, { status });
const SECRET = "very-secret";
const key = (c: string) => `ahapuzzle/${c.repeat(24)}`;
const clip = { secure_url: "https://res.cloudinary.com/demo/video/upload/v1/r.mp4", format: "mp4", width: 720, height: 1280, bytes: 1_300_000, duration: 8, frame_rate: 30, rotation: 0 };
const fits = { width: 720, height: 1280, durationMs: 8000, sizeBytes: 1_300_000, frameRate: 30 };

beforeAll(async () => void (t = await createTestDb()));
afterAll(() => t.close());
beforeEach(async () => {
  vi.stubEnv("CLOUDINARY_URL", `cloudinary://12345:${SECRET}@demo`);
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => answer(url, init));
  answer.mockReset();
  await t.prisma.content.deleteMany();
  await t.prisma.mediaAsset.deleteMany();
});
afterEach(() => void (vi.unstubAllEnvs(), vi.unstubAllGlobals()));

const reel = (change: object = {}) =>
  ContentInput.parse({
    format: "REEL", language: "EN", title: "Reel", category: "VISUAL", type: "RIDDLE", difficulty: "EASY",
    question: "Q?", answer: "A", explanation: "", caption: "Watch", hashtags: "#AhaPuzzle", options: [], imageId: null,
    script: { hook: "Look", scenes: [{ narration: "Hi", onScreenText: "", visual: "", seconds: null }] },
    ...change,
  });
async function addVideo(storageKey = key("v"), details: object = {}) {
  answer.mockReturnValueOnce(json({ ...clip, ...details }));
  const saved = await saveVideo(t.prisma, { storageKey, fileName: "reel.mp4" });
  if (!saved || !("video" in saved)) throw new Error("not saved");
  return saved.video;
}

describe("Meta's Reel rules", () => {
  it("accepts a 9:16 clip of the right length", () => {
    expect(reelProblems(fits)).toEqual([]);
    expect(reelProblems({ ...fits, width: 1080, height: 1920, frameRate: null })).toEqual([]);
    expect(reelProblems({ ...fits, width: 720, height: 1282 })).toEqual([]);
  });
  it("explains each problem", () => {
    expect(reelProblems({ ...fits, sizeBytes: 8 * 1024 * 1024 + 1 })).toEqual(["It's larger than 8 MB."]);
    expect(reelProblems({ ...fits, sizeBytes: 8 * 1024 * 1024 })).toEqual([]);
    expect(reelProblems({ ...fits, durationMs: 2900 })[0]).toMatch(/2\.9 seconds long/);
    expect(reelProblems({ ...fits, durationMs: 90_500 })[0]).toMatch(/3 to 90 seconds/);
    expect(reelProblems({ ...fits, width: 1280, height: 720 })[0]).toMatch(/portrait, 9:16/);
    expect(reelProblems({ ...fits, width: 450, height: 800 })[0]).toMatch(/at least 540 × 960/);
    expect(reelProblems({ ...fits, frameRate: 15 })[0]).toMatch(/15 frames per second/);
  });
});

describe("uploading a video", () => {
  it("signs an MP4-only upload to the video address, without the secret", () => {
    const p = allowVideoUpload();
    expect(p.url).toBe("https://api.cloudinary.com/v1_1/demo/video/upload");
    expect(p.storageKey).toMatch(STORAGE_KEY);
    expect(p.fields).toMatchObject({ public_id: p.storageKey, overwrite: "false", allowed_formats: "mp4" });
    expect(p.fields).not.toHaveProperty("transformation");
    expect(JSON.stringify(p)).not.toContain(SECRET);
  });

  it("keeps a video that fits, as measured by Cloudinary, once", async () => {
    const a = await addVideo();
    expect(answer.mock.calls[0][0]).toBe(`https://api.cloudinary.com/v1_1/demo/resources/video/upload/${encodeURIComponent(key("v"))}?media_metadata=true`);
    expect(a).toMatchObject({ width: 720, height: 1280, durationMs: 8000, sizeBytes: 1_300_000, url: clip.secure_url });
    expect((await addVideo()).id).toBe(a.id);
    expect(await t.prisma.mediaAsset.findFirstOrThrow()).toMatchObject({ kind: "VIDEO", fileType: "video/mp4" });
  });

  it("deletes a video that can't be a Reel and says why", async () => {
    answer.mockReturnValueOnce(json({ ...clip, bytes: 9_000_000, width: 1920, height: 1080 })).mockReturnValueOnce(json({ result: "ok" }));
    const saved = await saveVideo(t.prisma, { storageKey: key("w"), fileName: "wide.mp4" });
    expect(saved).toEqual({ problems: [expect.stringMatching(/8 MB/), expect.stringMatching(/portrait/)] });
    expect(answer.mock.calls[1][0]).toBe("https://api.cloudinary.com/v1_1/demo/video/destroy");
    expect(await t.prisma.mediaAsset.count()).toBe(0);
  });

  it("treats a phone video turned on its side as turned", async () => {
    const v = await addVideo(key("p"), { width: 1280, height: 720, rotation: 90 });
    expect(v).toMatchObject({ width: 720, height: 1280 });
  });

  it("refuses anything that isn't a stored MP4", async () => {
    answer.mockReturnValueOnce(json({ error: { message: "not found" } }, 404)).mockReturnValueOnce(json({ result: "not found" }));
    expect(await saveVideo(t.prisma, { storageKey: key("x"), fileName: "x.mp4" })).toBeNull();
    answer.mockReturnValueOnce(json({ ...clip, format: "mov" })).mockReturnValueOnce(json({ result: "ok" }));
    expect(await saveVideo(t.prisma, { storageKey: key("y"), fileName: "y.mov" })).toBeNull();
    expect(answer.mock.calls.filter(([url]) => url.endsWith("/video/destroy"))).toHaveLength(2);
    answer.mockReturnValueOnce(json({ ...clip, duration: undefined })).mockReturnValueOnce(json({ result: "ok" }));
    expect(await saveVideo(t.prisma, { storageKey: key("z"), fileName: "z.mp4" })).toBeNull();
    expect(await t.prisma.mediaAsset.count()).toBe(0);
  });

  it("deletes an unused video from the video storage", async () => {
    const v = await addVideo();
    answer.mockReturnValueOnce(json({ result: "ok" }));
    expect(await deleteImage(t.prisma, v.id)).toBeNull();
    expect(answer.mock.calls.at(-1)![0]).toBe("https://api.cloudinary.com/v1_1/demo/video/destroy");
  });
});

describe("videos and images stay apart", () => {
  it("never offers a video as an image", async () => {
    const v = await addVideo();
    answer.mockReturnValueOnce(json({ secure_url: "https://res.cloudinary.com/demo/image/upload/v1/a.png", format: "png", width: 10, height: 10, bytes: 5 }));
    const image = (await saveImage(t.prisma, { storageKey: key("i"), fileName: "a.png" }))!;
    expect((await listImages(t.prisma)).items.map((i) => i.id)).toEqual([image.id]);
    expect((await listImages(t.prisma)).total).toBe(1);
    expect((await listImageChoices(t.prisma)).map((i) => i.id)).toEqual([image.id]);
    expect(await getImage(t.prisma, v.id)).toBeNull();
    expect((await listVideos(t.prisma)).map((x) => x.id)).toEqual([v.id]);
  });

  it("refuses a video as the image, and an image as the video", async () => {
    const v = await addVideo();
    answer.mockReturnValueOnce(json({ secure_url: "https://res.cloudinary.com/demo/image/upload/v1/a.png", format: "png", width: 10, height: 10, bytes: 5 }));
    const image = (await saveImage(t.prisma, { storageKey: key("i"), fileName: "a.png" }))!;
    expect(await createContent(t.prisma, reel({ imageId: v.id }))).toBe("no-image");
    expect(await createContent(t.prisma, reel({ videoId: image.id }))).toBe("no-video");
    expect(await createContent(t.prisma, reel({ videoId: "gone" }))).toBe("no-video");
    expect(await t.prisma.content.count()).toBe(0);
  });
});

describe("a Reel with its video", () => {
  it("saves, shows, replaces and removes the video", async () => {
    const [a, b] = [await addVideo(key("a")), await addVideo(key("b"))];
    const created = await createContent(t.prisma, reel({ videoId: a.id }));
    if (typeof created === "string") throw new Error(created);
    let c = (await getContent(t.prisma, created.id))!;
    expect(c.video?.id).toBe(a.id);
    expect(c.image).toBeNull();
    for (const videoId of [b.id, null]) {
      expect(await updateContent(t.prisma, { id: c.id, version: c.updatedAt, content: reel({ videoId }) })).toBeNull();
      c = (await getContent(t.prisma, c.id))!;
      expect(c.video?.id ?? null).toBe(videoId);
    }
  });

  it("drops the video when the item becomes a post", async () => {
    const v = await addVideo();
    expect(reel({ videoId: v.id, format: "POST" }).videoId).toBeNull();
    expect(ContentInput.parse({ ...reel(), videoId: undefined }).videoId).toBeNull();
  });

  it("needs a video before review, and shows it in the review list", async () => {
    const created = await createContent(t.prisma, reel());
    if (typeof created === "string") throw new Error(created);
    let c = (await getContent(t.prisma, created.id))!;
    expect(await takeStep(t.prisma, { id: c.id, version: c.updatedAt, to: "READY_FOR_REVIEW" })).toEqual({ missing: ["a video"] });
    const v = await addVideo();
    expect(await updateContent(t.prisma, { id: c.id, version: c.updatedAt, content: reel({ videoId: v.id }) })).toBeNull();
    c = (await getContent(t.prisma, c.id))!;
    expect(await takeStep(t.prisma, { id: c.id, version: c.updatedAt, to: "READY_FOR_REVIEW" })).toBeNull();
    expect((await listForReview(t.prisma)).items[0].video?.id).toBe(v.id);
  });

  it("keeps a video that a Reel uses", async () => {
    const v = await addVideo();
    await createContent(t.prisma, reel({ videoId: v.id }));
    expect(await deleteImage(t.prisma, v.id)).toBe("in-use");
    expect((await listVideos(t.prisma))[0].usedIn).toHaveLength(1);
  });
});
