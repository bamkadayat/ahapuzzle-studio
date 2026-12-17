import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resized } from "@/lib/images";
import { pageNumber } from "@/lib/paging";
import { ContentInput } from "@/server/content/input";
import { getContent, listContent } from "@/server/content/queries";
import { createContent, updateContent } from "@/server/content/service";
import { listImages } from "@/server/media/queries";
import { deleteImage, saveImage } from "@/server/media/service";
import { allowUpload, sign, STORAGE_KEY } from "@/server/media/storage";
import { createTestDb } from "./test-db";

let t: Awaited<ReturnType<typeof createTestDb>>;
const queries: string[] = [];
const answer = vi.fn<(url: string, init?: RequestInit) => Response>();
const json = (body: object, status = 200) => Response.json(body, { status });
const SECRET = "very-secret";
const KEY = `ahapuzzle/${"a".repeat(24)}`;
const stored = { secure_url: "https://res.cloudinary.com/demo/image/upload/v1/a.png", format: "png", width: 1200, height: 800, bytes: 5000 };

beforeAll(async () => void (t = await createTestDb({ onQuery: (sql) => queries.push(sql) })));
afterAll(() => t.close());
beforeEach(async () => {
  vi.stubEnv("CLOUDINARY_URL", `cloudinary://12345:${SECRET}@demo`);
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => answer(url, init));
  answer.mockReset();
  await t.prisma.content.deleteMany();
  await t.prisma.mediaAsset.deleteMany();
});
afterEach(() => void (vi.unstubAllEnvs(), vi.unstubAllGlobals()));

const input = (imageId: string | null) =>
  ContentInput.parse({
    format: "POST",
    language: "EN",
    script: null,
    title: "Puzzle", category: "VISUAL", type: "RIDDLE", difficulty: "EASY",
    question: "", answer: "", explanation: "", caption: "", hashtags: "", options: [], imageId,
  });
async function addImage(storageKey = KEY) {
  answer.mockReturnValueOnce(json(stored));
  return (await saveImage(t.prisma, { storageKey, fileName: "cat.png" }))!;
}
async function addContent(imageId: string | null) {
  const result = await createContent(t.prisma, input(imageId));
  if (typeof result === "string") throw new Error(result);
  return (await getContent(t.prisma, result.id))!;
}

describe("upload permission", () => {
  it("signs the way Cloudinary documents it", () => {
    expect(sign({ timestamp: "1315060510", public_id: "sample_image" }, "abcd")).toBe("b4ad47fb4e25c7bf5f92a20089f9db59bc302313");
  });

  it("gives the browser a new random name each time, and never the secret", () => {
    const [a, b] = [allowUpload(), allowUpload()];
    expect(a.storageKey).toMatch(STORAGE_KEY);
    expect(a.storageKey).not.toBe(b.storageKey);
    expect(a.fields).toMatchObject({ public_id: a.storageKey, overwrite: "false", allowed_formats: "png,jpg,webp" });
    expect(JSON.stringify(a)).not.toContain(SECRET);
  });

  it.each(["", "https://12345:x@demo", "cloudinary://demo"])("refuses the setting %j", (value) => {
    vi.stubEnv("CLOUDINARY_URL", value);
    expect(() => allowUpload()).toThrow("CLOUDINARY_URL is missing or invalid.");
  });
});

describe("library", () => {
  it("saves what Cloudinary reports, once", async () => {
    const first = await addImage();
    const second = await addImage();
    expect(second.id).toBe(first.id);
    expect(await t.prisma.mediaAsset.findMany()).toMatchObject([
      { storageKey: KEY, fileName: "cat.png", fileType: "image/png", width: 1200, height: 800, sizeBytes: 5000 },
    ]);
  });

  it("saves nothing when the file never arrived, has another format, or Cloudinary is down", async () => {
    answer.mockReturnValueOnce(json({}, 404));
    expect(await saveImage(t.prisma, { storageKey: KEY, fileName: "x" })).toBeNull();
    answer.mockReturnValueOnce(json({ ...stored, format: "svg" }));
    expect(await saveImage(t.prisma, { storageKey: KEY, fileName: "x" })).toBeNull();
    answer.mockReturnValueOnce(json({}, 500));
    await expect(saveImage(t.prisma, { storageKey: KEY, fileName: "x" })).rejects.toThrow("Cloudinary answered 500.");
    expect(await t.prisma.mediaAsset.count()).toBe(0);
  });

  it("deletes an unused image in both places", async () => {
    const { id } = await addImage();
    answer.mockReturnValueOnce(json({ result: "ok" }));
    expect(await deleteImage(t.prisma, id)).toBeNull();
    expect(String(answer.mock.lastCall?.[1]?.body)).toContain(encodeURIComponent(KEY));
    expect(await t.prisma.mediaAsset.count()).toBe(0);
    expect(await deleteImage(t.prisma, id)).toBe("missing");
  });

  it("keeps the image listed when Cloudinary can't delete it, so it can be tried again", async () => {
    const { id } = await addImage();
    answer.mockReturnValueOnce(json({}, 500));
    await expect(deleteImage(t.prisma, id)).rejects.toThrow();
    expect(await t.prisma.mediaAsset.count()).toBe(1);
    answer.mockReturnValueOnce(json({ result: "not found" }));
    expect(await deleteImage(t.prisma, id)).toBeNull();
  });

  it("never deletes an image in use, and doesn't even ask Cloudinary", async () => {
    const { id } = await addImage();
    await addContent(id);
    answer.mockClear();
    expect(await deleteImage(t.prisma, id)).toBe("in-use");
    expect(answer).not.toHaveBeenCalled();
    expect((await listImages(t.prisma)).items[0].usedIn).toMatchObject([{ title: "Puzzle" }]);
  });
});

describe("images in content", () => {
  it("adds, replaces and removes the image", async () => {
    const [a, b] = [await addImage(), await addImage(`ahapuzzle/${"b".repeat(24)}`)];
    let content = await addContent(a.id);
    expect(content.image?.id).toBe(a.id);
    for (const imageId of [b.id, b.id, null]) {
      expect(await updateContent(t.prisma, { id: content.id, version: content.updatedAt, content: input(imageId) })).toBeNull();
      content = (await getContent(t.prisma, content.id))!;
      expect(content.image?.id ?? null).toBe(imageId);
    }
    expect(await t.prisma.mediaAsset.count()).toBe(2);
  });

  it("saves nothing when the chosen image was deleted", async () => {
    expect(await createContent(t.prisma, input("gone"))).toBe("no-image");
    expect(await t.prisma.content.count()).toBe(0);
    const { id, updatedAt: version } = await addContent(null);
    expect(await updateContent(t.prisma, { id, version, content: { ...input("gone"), title: "Changed" } })).toBe("no-image");
    expect((await getContent(t.prisma, id))?.title).toBe("Puzzle");
  });

  it("uses the same number of queries for one item as for many", async () => {
    const { id } = await addImage();
    const count = async () => {
      queries.length = 0;
      await listContent(t.prisma, {});
      await listImages(t.prisma);
      return queries.length;
    };
    await addContent(id);
    const one = await count();
    for (let i = 0; i < 10; i++) await addContent(id);
    expect(await count()).toBe(one);
  });
});

it("builds smaller versions and reads page numbers", () => {
  expect(resized(stored.secure_url, "thumb")).toBe("https://res.cloudinary.com/demo/image/upload/c_fill,w_336,h_224,f_auto,q_auto/v1/a.png");
  expect(["3", undefined, "-1", "1e999", "2.5", "x"].map(pageNumber)).toEqual([3, 1, 1, 1, 1, 1]);
});
