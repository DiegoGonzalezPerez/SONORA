import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PlayerCore } from "../../.test-build/block-b/player/player-core.js";

class FakeMedia {
  listeners = new Map();
  assignments = [];
  _src = "";
  _crossOrigin = null;
  srcObject = null;
  volume = 1;
  muted = false;
  currentTime = 0;
  duration = 0;
  error = null;

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  removeAttribute(name) {
    if (name === "src") this._src = "";
  }

  set src(value) {
    this.assignments.push(["src", value]);
    this._src = value;
  }

  set crossOrigin(value) {
    this.assignments.push(["crossOrigin", value]);
    this._crossOrigin = value;
  }

  get crossOrigin() {
    return this._crossOrigin;
  }

  get src() {
    return this._src;
  }

  pause() {}

  load() {}

  async play() {}
}

function createTrack(source) {
  return {
    id: "stream-track",
    title: "Online track",
    creator: "Test provider",
    artwork: "",
    duration: 0,
    kind: "audio",
    source,
  };
}

describe("PlayerCore online sources", () => {
  it("sets anonymous CORS before loading an HTTP(S) streaming URL", async (context) => {
    const previousWindow = globalThis.window;
    globalThis.window = {
      AudioContext: undefined,
      clearInterval: globalThis.clearInterval,
    };
    context.after(() => {
      if (previousWindow === undefined) delete globalThis.window;
      else globalThis.window = previousWindow;
    });

    const media = new FakeMedia();
    const player = new PlayerCore(media, []);
    await player.play(createTrack("https://stream.example.test/audio.mp3"));

    assert.equal(media.crossOrigin, "anonymous");
    assert.deepEqual(media.assignments, [
      ["crossOrigin", "anonymous"],
      ["src", "https://stream.example.test/audio.mp3"],
    ]);
    assert.equal(player.getSnapshot().phase, "playing");
    await player.dispose();
  });

  it("does not enable CORS for local blob sources", async (context) => {
    const previousWindow = globalThis.window;
    globalThis.window = {
      AudioContext: undefined,
      clearInterval: globalThis.clearInterval,
    };
    context.after(() => {
      if (previousWindow === undefined) delete globalThis.window;
      else globalThis.window = previousWindow;
    });

    const media = new FakeMedia();
    const player = new PlayerCore(media, []);
    await player.play(createTrack("blob:http://localhost/local-audio"));

    assert.equal(media.crossOrigin, null);
    assert.deepEqual(media.assignments, [
      ["crossOrigin", null],
      ["src", "blob:http://localhost/local-audio"],
    ]);
    await player.dispose();
  });
});
