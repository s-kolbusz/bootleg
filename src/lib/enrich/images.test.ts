import { describe, expect, it } from "vitest";
import { inlineImages } from "./images";

describe("inlineImages", () => {
  it("replaces image and cover URLs with data URLs, fetching each URL once", async () => {
    const asked: string[] = [];
    const fetchImage = async (url: string) => {
      asked.push(url);
      return url.includes("broken") ? null : `data:image/jpeg;base64,${asked.length}`;
    };
    const ds = {
      top_artists: [{ name: "A", image: "https://cdn-images.dzcdn.net/images/artist/abc/1000x1000-000000-80-0-0.jpg" }, { name: "B", image: null }],
      eras: [{ top_artist: { image: "https://cdn-images.dzcdn.net/images/artist/abc/1000x1000-000000-80-0-0.jpg" }, top_track: { cover: "https://i.ytimg.com/vi/x/hqdefault.jpg" } }],
      other: { image: "https://broken.example/x.jpg", title: "https://not-an-image-field.example" },
    };
    const out = await inlineImages(ds, fetchImage);
    expect(out.top_artists[0].image).toBe("data:image/jpeg;base64,1");
    expect(out.eras[0].top_artist.image).toBe("data:image/jpeg;base64,1");
    expect(out.eras[0].top_track.cover).toBe("data:image/jpeg;base64,2");
    expect(out.other.image).toBeNull();
    expect(out.other.title).toBe("https://not-an-image-field.example");
    // Deezer pictures are fetched at 500 px, enough for the cards
    expect(asked[0]).toBe("https://cdn-images.dzcdn.net/images/artist/abc/500x500-000000-80-0-0.jpg");
    expect(asked.length).toBe(3);
    expect(ds.top_artists[0].image).toContain("https://"); // input untouched
  });
});
