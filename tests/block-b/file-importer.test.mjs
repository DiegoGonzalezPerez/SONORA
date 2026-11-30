import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { importMediaFiles, releaseImportedTrack } from "../../.test-build/block-b/media/file-importer.js";

describe("importMediaFiles", () => {
  it("imports multiple audio and video files with the right media kinds", () => {
    const tracks = importMediaFiles([
      new File(["audio"], "song.mp3", { type: "audio/mpeg" }),
      new File(["video"], "clip.webm", { type: "video/webm" }),
    ]);

    try {
      assert.deepEqual(tracks.map(({ title, kind }) => ({ title, kind })), [
        { title: "song", kind: "audio" },
        { title: "clip", kind: "video" },
      ]);
      assert.ok(tracks.every(({ source }) => typeof source === "string" && source.startsWith("blob:")));
    } finally {
      tracks.forEach(releaseImportedTrack);
    }
  });

  it("uses a supported extension when the browser provides a generic MIME type", () => {
    const [track] = importMediaFiles([
      new File(["audio"], "recording.wav", { type: "application/octet-stream" }),
    ]);

    try {
      assert.equal(track.kind, "audio");
    } finally {
      releaseImportedTrack(track);
    }
  });

  it("rejects an unsupported selection before creating any object URLs", (context) => {
    const createObjectURL = context.mock.method(URL, "createObjectURL");

    assert.throws(
      () => importMediaFiles([
        new File(["audio"], "song.mp3", { type: "audio/mpeg" }),
        new File(["unknown"], "archive.zip", { type: "application/zip" }),
      ]),
      { message: 'El formato de "archive.zip" no es compatible para importación.' },
    );
    assert.equal(createObjectURL.mock.callCount(), 0);
  });
});

describe("releaseImportedTrack", () => {
  it("revokes blob URLs and leaves non-blob sources alone", (context) => {
    const revokeObjectURL = context.mock.method(URL, "revokeObjectURL");

    releaseImportedTrack({
      id: "local-track",
      title: "Imported",
      creator: "Local",
      artwork: "",
      duration: 0,
      kind: "audio",
      source: "blob:http://localhost/imported",
    });
    releaseImportedTrack({
      id: "remote-track",
      title: "Remote",
      creator: "Remote",
      artwork: "",
      duration: 0,
      kind: "audio",
      source: "https://example.com/audio.mp3",
    });

    assert.equal(revokeObjectURL.mock.callCount(), 1);
    assert.equal(revokeObjectURL.mock.calls[0].arguments[0], "blob:http://localhost/imported");
  });
});
