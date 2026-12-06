import { describe, expect, it } from "vitest";
import { artistWords } from "./artist";
import { intentScore } from "./intent";
import { matchSearches } from "./searches";

const T = Date.UTC(2026, 5, 1, 12);
const min = 60_000;
const artists = [
  { index: 0, words: artistWords("Fred again..") },
  { index: 1, words: artistWords("ive") },
  { index: 2, words: artistWords("Home") },
];
const recordings = [{ index: 0, artist: 0, words: artistWords("Talk of the Town") }];

describe("matchSearches", () => {
  it("full words of the name inside the query, confirmed by a play within 10 min", () => {
    const out = matchSearches([{ query: "fred again boiler room", t: T }], artists, recordings, [{ t: T + 3 * min, artist: 0 }]);
    expect(out).toEqual([{ artist: 0, t: T }]);
  });

  it("partial words never match", () => {
    expect(matchSearches([{ query: "native instruments", t: T }], artists, recordings, [{ t: T + min, artist: 1 }])).toEqual([]);
  });

  it("a recording title counts as searching its artist", () => {
    expect(matchSearches([{ query: "talk of the town", t: T }], artists, recordings, [{ t: T + 2 * min, artist: 0 }])).toEqual([{ artist: 0, t: T }]);
  });

  it("without a play there is nothing; with a play 5 min later there is one", () => {
    expect(matchSearches([{ query: "home", t: T }], artists, recordings, [])).toEqual([]);
    expect(matchSearches([{ query: "home", t: T }], artists, recordings, [{ t: T + 5 * min, artist: 2 }])).toEqual([{ artist: 2, t: T }]);
  });

  it("a play after 10 min or before the search does not confirm; unmatched queries leave no trace", () => {
    const plays = [{ t: T + 11 * min, artist: 0 }, { t: T - min, artist: 0 }];
    const out = matchSearches([{ query: "fred again", t: T }, { query: "pierogi recipe", t: T }], artists, recordings, plays);
    expect(out).toEqual([]);
  });
});

describe("intentScore", () => {
  it("0.5 x returns + 0.25 searched + 0.25 saved", () => {
    expect(intentScore(1, false, false)).toBe(0);
    expect(intentScore(2, false, true)).toBe(0.5);
    expect(intentScore(4, true, true)).toBe(0.875);
    expect(intentScore(0, true, false)).toBe(0.25);
  });
});
