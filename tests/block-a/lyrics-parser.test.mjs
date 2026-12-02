import assert from "node:assert/strict";
import test from "node:test";

import { parseLyricsText, parseSyncedLyrics } from "../../.test-build/block-a/lyrics/lyrics-parser.js";
import {
  findTrackLyrics,
  LyricsRateLimitError,
  toLyricsDocument,
} from "../../.test-build/block-a/lyrics/lrclib-service.js";

const track = { title: "Cafe Sol", creator: "Test Artist", duration: 123 };

test("parseSyncedLyrics converts LRC timestamps and sorts lines chronologically", () => {
  const lines = parseSyncedLyrics("[00:02.5]Segunda línea\n[00:01.25]Primera línea");

  assert.deepEqual(lines, [
    { time: 1.25, text: "Primera línea" },
    { time: 2.5, text: "Segunda línea" },
  ]);
});

test("parseSyncedLyrics expands repeated timestamps and ignores metadata and empty lines", () => {
  const lines = parseSyncedLyrics("[ar:Artista]\n[00:03.00][00:04.20]Coro\n[00:05.00] ");

  assert.deepEqual(lines, [
    { time: 3, text: "Coro" },
    { time: 4.2, text: "Coro" },
  ]);
});

test("parseLyricsText falls back to plain text when no LRC timestamps exist", () => {
  assert.deepEqual(parseLyricsText("Primera línea\n\nSegunda línea"), {
    lines: [
      { time: null, text: "Primera línea" },
      { time: null, text: "Segunda línea" },
    ],
    synchronized: false,
  });
});

test("findTrackLyrics requests LRCLIB with track metadata and client identification", async () => {
  let requestUrl = "";
  let clientHeader = "";
  const request = async (input, init) => {
    requestUrl = String(input);
    clientHeader = new Headers(init.headers).get("Lrclib-Client");
    return new Response(JSON.stringify({
      trackName: track.title,
      artistName: track.creator,
      duration: track.duration,
      syncedLyrics: "[00:01.00]Test line",
      plainLyrics: "Test line",
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const lyrics = await findTrackLyrics(track, new AbortController().signal, request);

  assert.equal(lyrics?.trackName, track.title);
  assert.equal(clientHeader, "SONORA/0.1.0");
  assert.match(requestUrl, /track_name=Cafe\+Sol/);
  assert.match(requestUrl, /artist_name=Test\+Artist/);
  assert.match(requestUrl, /duration=123/);
});

test("findTrackLyrics falls back to an exact title and artist search after a 404", async () => {
  const requestUrls = [];
  const request = async (input) => {
    const url = new URL(String(input));
    requestUrls.push(url.pathname);

    if (url.pathname.endsWith("/get")) {
      return new Response("Not found", { status: 404 });
    }

    return new Response(JSON.stringify([
      {
        trackName: "Different song",
        artistName: track.creator,
        duration: track.duration,
        syncedLyrics: "[00:00.00]Wrong match",
      },
      {
        trackName: "Café Sol",
        artistName: track.creator,
        duration: track.duration + 1,
        syncedLyrics: "[00:00.00]Matching line",
      },
    ]), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const lyrics = await findTrackLyrics(track, new AbortController().signal, request);

  assert.deepEqual(requestUrls, ["/api/get", "/api/search"]);
  assert.equal(lyrics?.trackName, "Café Sol");
});

test("findTrackLyrics returns null when LRCLIB has no matching title and artist", async () => {
  const request = async (input) => {
    if (new URL(String(input)).pathname.endsWith("/get")) {
      return new Response("Not found", { status: 404 });
    }

    return new Response("[]", {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const lyrics = await findTrackLyrics(track, new AbortController().signal, request);

  assert.equal(lyrics, null);
});

test("toLyricsDocument displays plain LRCLIB lyrics without synchronization", () => {
  const document = toLyricsDocument({
    trackName: track.title,
    artistName: track.creator,
    duration: track.duration,
    plainLyrics: "First test line\nSecond test line",
    syncedLyrics: null,
    instrumental: false,
  });

  assert.deepEqual(document, {
    synchronized: false,
    lines: [
      { time: null, text: "First test line" },
      { time: null, text: "Second test line" },
    ],
  });
});

test("findTrackLyrics respects the API rate-limit response", async () => {
  let followUpRequests = 0;
  const request = async () => new Response("Rate limited", {
    status: 429,
    headers: { "Retry-After": "30" },
  });

  await assert.rejects(
    findTrackLyrics(track, new AbortController().signal, request),
    (error) => error instanceof LyricsRateLimitError && /30 segundos/.test(error.message),
  );
  await assert.rejects(
    findTrackLyrics(track, new AbortController().signal, async () => {
      followUpRequests += 1;
      return new Response("{}", { status: 200 });
    }),
    LyricsRateLimitError,
  );
  assert.equal(followUpRequests, 0);
});
