import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { deleteMedia, getMediaUrl, onMediaAdded, putMedia } from "./media";

const jpeg = (bytes: number[]) => new File([new Uint8Array([0xff, 0xd8, 0xff, ...bytes])], "photo.jpeg", { type: "image/jpeg" });

describe("media URLs", () => {
  it("shows a picture added after a slide looked for it and found nothing", async () => {
    // A slide points at a picture that isn't here yet (e.g. from a backup that lacked it)…
    const file = jpeg([1, 2, 3]);
    const { id } = await putMedia(file);
    await deleteMedia(id);
    expect(await getMediaUrl(id)).toBeUndefined();

    // …then the same JPEG is added again: same content, same id.
    const again = await putMedia(jpeg([1, 2, 3]));
    expect(again.id).toBe(id);
    expect(await getMediaUrl(id)).toMatch(/^blob:/);
  });

  it("tells listeners when a file is added", async () => {
    const seen: string[] = [];
    const stop = onMediaAdded((id) => seen.push(id));
    const { id } = await putMedia(jpeg([4, 5, 6]));
    stop();
    await putMedia(jpeg([7, 8, 9]));
    expect(seen).toEqual([id]);
  });
});

describe("files without a type", () => {
  it("are stored with the type worked out from their bytes", async () => {
    const info = await putMedia(new File([new Uint8Array([0xff, 0xd8, 0xff, 0x10, 0x11])], "from-phone", { type: "" }));
    expect(info.type).toBe("image/jpeg");
  });
});
