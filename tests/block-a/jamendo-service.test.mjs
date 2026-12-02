import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getJamendoTracksByIds,
  searchJamendo,
} from "../../.test-build/block-a/jamendo/jamendo-service.js";

const apiTrack = {
  id: 12345,
  name: "Open Skies",
  artist_name: "The Example",
  duration: 187,
  audio: "https://stream.example.test/open-skies.mp3",
  image: "https://images.example.test/open-skies.jpg",
  shareurl: "https://www.jamendo.com/track/12345",
  license_ccurl: "https://creativecommons.org/licenses/by/4.0/",
};

describe("searchJamendo", () => {
  it("searches the catalog and maps tracks with attribution and license", async () => {
    let requestedUrl;
    const request = async (input) => {
      requestedUrl = new URL(input);
      return Response.json({
        headers: { status: "success" },
        results: [apiTrack],
      });
    };

    const tracks = await searchJamendo(" jazz ", "public-client-id", request);

    assert.equal(requestedUrl.origin, "https://api.jamendo.com");
    assert.equal(requestedUrl.pathname, "/v3.0/tracks/");
    assert.equal(requestedUrl.searchParams.get("client_id"), "public-client-id");
    assert.equal(requestedUrl.searchParams.get("tags"), "jazz");
    assert.equal(requestedUrl.searchParams.get("search"), null);
    assert.equal(requestedUrl.searchParams.get("include"), "licenses");
    assert.equal(tracks.length, 1);
    assert.deepEqual(tracks[0], {
      id: "jamendo:12345",
      provider: "jamendo",
      providerId: "12345",
      title: "Open Skies",
      creator: "The Example",
      artwork: `url("${apiTrack.image}")`,
      duration: 187,
      kind: "audio",
      source: apiTrack.audio,
      providerUrl: apiTrack.shareurl,
      licenseUrl: apiTrack.license_ccurl,
      suggested: false,
      description: "Canción de The Example · Jamendo",
    });
  });

  it("uses general search for non-genre terms", async () => {
    let requestedUrl;
    const request = async (input) => {
      requestedUrl = new URL(input);
      return Response.json({
        headers: { status: "success" },
        results: [apiTrack],
      });
    };

    await searchJamendo("open skies", "public-client-id", request);

    assert.equal(requestedUrl.searchParams.get("search"), "open skies");
    assert.equal(requestedUrl.searchParams.get("tags"), null);
  });

  it("returns no results for blank input and reports missing credentials", async () => {
    const request = async () => {
      throw new Error("The API should not be called");
    };

    assert.deepEqual(await searchJamendo("  ", "public-client-id", request), []);
    await assert.rejects(searchJamendo("jazz", "", request), /Falta configurar Jamendo/);
  });

  it("rejects unsuccessful API responses", async () => {
    const request = async () => Response.json({
      headers: { status: "failed", error_message: "Invalid client id" },
      results: [],
    });

    await assert.rejects(
      searchJamendo("jazz", "public-client-id", request),
      /Invalid client id/,
    );
  });

  it("omits results with invalid stream URLs or duration", async () => {
    const request = async () => Response.json({
      headers: { status: "success" },
      results: [
        apiTrack,
        { ...apiTrack, id: 2, audio: "javascript:alert(1)" },
        { ...apiTrack, id: 3, duration: 0 },
      ],
    });

    const tracks = await searchJamendo("jazz", "public-client-id", request);

    assert.deepEqual(tracks.map(({ id }) => id), ["jamendo:12345"]);
  });

  it("recovers persisted Jamendo playlist IDs from the provider", async () => {
    let requestedUrl;
    const request = async (input) => {
      requestedUrl = new URL(input);
      return Response.json({
        headers: { status: "success" },
        results: [apiTrack],
      });
    };

    const tracks = await getJamendoTracksByIds(
      ["jamendo:12345", "local-track"],
      "public-client-id",
      request,
    );

    assert.equal(requestedUrl.searchParams.get("id"), "12345");
    assert.deepEqual(tracks.map(({ id }) => id), ["jamendo:12345"]);
    assert.equal(tracks[0].providerUrl, apiTrack.shareurl);
    assert.equal(tracks[0].licenseUrl, apiTrack.license_ccurl);
  });
});
