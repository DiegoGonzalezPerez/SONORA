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
  playError = null;

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    this.listeners.set(type, listeners.filter((entry) => entry !== listener));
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

  async play() {
    if (this.playError) throw this.playError;
  }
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

  it("falls back to direct audio playback when a remote audio source rejects CORS", async (context) => {
    const previousWindow = globalThis.window;
    const previousDocument = globalThis.document;
    globalThis.window = {
      AudioContext: undefined,
      clearInterval: globalThis.clearInterval,
    };
    const fallbackMedia = new FakeMedia();
    globalThis.document = {
      createElement: (tag) => {
        assert.equal(tag, "audio");
        return fallbackMedia;
      },
    };
    context.after(() => {
      if (previousWindow === undefined) delete globalThis.window;
      else globalThis.window = previousWindow;
      if (previousDocument === undefined) delete globalThis.document;
      else globalThis.document = previousDocument;
    });

    const media = new FakeMedia();
    media.error = { code: 4 };
    media.playError = Object.assign(new Error("No supported source"), {
      name: "NotSupportedError",
    });
    const player = new PlayerCore(media, []);
    await player.play(createTrack("https://stream.example.test/no-cors.mp3"));

    assert.equal(media.crossOrigin, "anonymous");
    assert.equal(fallbackMedia.src, "https://stream.example.test/no-cors.mp3");
    assert.equal(fallbackMedia.crossOrigin, null);
    assert.equal(player.getSnapshot().phase, "playing");
    assert.equal(player.getSnapshot().audioProcessingAvailable, false);
    assert.match(player.getSnapshot().playbackNotice, /no permite usar el ecualizador ni el visualizador/);
    assert.equal(player.getFrequencyData(), null);

    player.setEqualizerGain(60, 6);
    assert.equal(player.getSnapshot().equalizerGains[60], 0);

    media.error = null;
    media.playError = null;
    await player.play({
      ...createTrack("https://stream.example.test/with-cors.mp3"),
      id: "stream-track-with-cors",
    });
    assert.equal(player.getSnapshot().audioProcessingAvailable, true);
    assert.equal(player.getSnapshot().playbackNotice, null);
    assert.equal(media.src, "https://stream.example.test/with-cors.mp3");
    assert.equal(fallbackMedia.src, "");
    await player.dispose();
  });

  it("does not carry a video's autoplay mute into audio tracks", async (context) => {
    const previousWindow = globalThis.window;
    globalThis.window = {
      AudioContext: undefined,
      clearInterval: globalThis.clearInterval,
    };
    context.after(() => {
      if (previousWindow === undefined) delete globalThis.window;
      else globalThis.window = previousWindow;
    });

    const player = new PlayerCore(new FakeMedia(), []);
    await player.play({
      ...createTrack("blob:http://localhost/video"),
      id: "muted-demo-video",
      kind: "video",
      autoplayMuted: true,
    });

    assert.equal(player.getSnapshot().muted, true);
    assert.equal(player.getSnapshot().preferredMuted, false);
    assert.equal(player.getSnapshot().mutePreferenceExplicit, false);

    await player.play(createTrack("blob:http://localhost/audio"));
    assert.equal(player.getSnapshot().muted, false);

    player.toggleMute();
    assert.equal(player.getSnapshot().preferredMuted, true);
    assert.equal(player.getSnapshot().mutePreferenceExplicit, true);

    await player.play({
      ...createTrack("blob:http://localhost/next-audio"),
      id: "next-audio",
    });
    assert.equal(player.getSnapshot().muted, true);
    await player.dispose();
  });
});
