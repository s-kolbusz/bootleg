import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { POOL_EN } from "../../i18n/pool.en";
import { POOL_PL } from "../../i18n/pool.pl";
import type { Lang, Tone, WrappedDataset } from "../../types/wrapped";
import { galleryDataset } from "../__fixtures__/gallery";
import { CARD_COPY, COMMON_FACTS, cardFacts, chooseCopy, fillText, matches, validatePool, type Condition, type CopyVariant } from "./copyPool";
import { MIDDLE_CARDS, STORY_ORDER } from "./pool";

const base = galleryDataset("j-history");
const clone = (): WrappedDataset => structuredClone(base);

/** A variant with defaults: the top-guest headline, both tones, always matching, weight 1. */
const v = (text: string, over: Partial<CopyVariant> = {}): CopyVariant => ({ card: "top-guest", slot: "headline", tone: "both", when: {}, weight: 1, text, ...over });
const pick = (pool: CopyVariant[], data = base, lang: Lang = "pl", tone: Tone = "roast", cards: readonly string[] = STORY_ORDER) => chooseCopy(data, lang, tone, cards, pool);
const headline = (pool: CopyVariant[], data = base, lang: Lang = "pl", tone: Tone = "roast") => pick(pool, data, lang, tone)["top-guest"]?.headline;
/** The dataset with the top guest's plays set to `n`. */
const guestPlays = (n: number) => {
  const d = clone();
  d.top_guest!.guests[0].plays = n;
  return d;
};

describe("empty pool", () => {
  it("the shipped pools are valid", () => {
    expect(validatePool(POOL_PL, "pl")).toEqual([]);
    expect(validatePool(POOL_EN, "en")).toEqual([]);
  });

  it("no slot gets a pool text, so every card keeps its own", () => {
    for (const lang of ["pl", "en"] as const) {
      for (const tone of ["classic", "roast"] as const) {
        expect(chooseCopy(base, lang, tone, STORY_ORDER, [])).toEqual({});
      }
    }
  });
});

describe("cards, slots and facts", () => {
  it("every middle card has slots; intro and summary take no pool text", () => {
    expect(Object.keys(CARD_COPY).sort()).toEqual([...MIDDLE_CARDS].sort());
    for (const def of Object.values(CARD_COPY)) expect(Object.keys(def.slots).length).toBeGreaterThan(0);
    const got = pick([v("A", { card: "intro" }), v("B", { card: "summary" })]);
    expect(got).toEqual({});
  });

  it("a card's facts are exactly the declared ones", () => {
    for (const card of MIDDLE_CARDS) {
      for (const lang of ["pl", "en"] as const) {
        const facts = cardFacts(card, base, lang);
        expect(facts, card).not.toBeNull();
        expect(Object.keys(facts!).sort(), card).toEqual(Object.keys({ ...COMMON_FACTS, ...CARD_COPY[card].facts }).sort());
      }
    }
  });

  it("facts have the declared kind (or no value)", () => {
    const typeOf = { number: "number", decimal: "number", year: "number", flag: "boolean", word: "string", text: "string" } as const;
    for (const card of MIDDLE_CARDS) {
      const facts = cardFacts(card, base, "pl")!;
      for (const [name, kind] of Object.entries({ ...COMMON_FACTS, ...CARD_COPY[card].facts })) {
        if (facts[name] !== null) expect(typeof facts[name], `${card}.${name}`).toBe(typeOf[kind]);
      }
    }
  });

  it("a card with no data has no facts and keeps its own text", () => {
    const d = clone();
    d.top_guest = undefined;
    expect(cardFacts("top-guest", d, "pl")).toBeNull();
    expect(headline([v("A")], d)).toBeUndefined();
  });

  it('"same as card NN" is the card\'s own rule on the data, whatever cards are shown', () => {
    const d = clone();
    d.veteran_artists[0].name = "Somebody Else";
    expect(cardFacts("most-loyal", d, "pl")!.sameAsCard11).toBe(false);
    d.veteran_artists[0].name = d.most_loyal!.artists[0].name;
    expect(cardFacts("most-loyal", d, "pl")!.sameAsCard11).toBe(true);
    // also with card 11 switched off: the card's own text says "again" then too
    const pool = [v("Znowu", { card: "most-loyal", when: { sameAsCard11: true } })];
    expect(pick(pool, d, "pl", "roast", STORY_ORDER.filter((id) => id !== "discoveries"))["most-loyal"]?.headline).toBe("Znowu");

    d.top_tracks[0].title = "Another Song";
    expect(cardFacts("year-long-track", d, "pl")!.sameAsCard08).toBe(false);
    d.top_tracks[0].title = d.year_long_track!.title;
    d.top_tracks[0].artist = d.year_long_track!.artist;
    expect(cardFacts("year-long-track", d, "pl")!.sameAsCard08).toBe(true);

    d.obsessions.detected_loops = [];
    d.obsessions.longest_loop.title = "Another Song";
    expect(cardFacts("loop-of-year", d, "pl")!.sameAsCard09).toBe(false);
    d.obsessions.longest_loop.title = d.loop_of_year!.title;
    d.obsessions.longest_loop.artist = d.loop_of_year!.artist;
    expect(cardFacts("loop-of-year", d, "pl")!.sameAsCard09).toBe(true);
  });

  it("hours have no value under one hour, where the cards write minutes", () => {
    const d = clone();
    d.top_artists[0].hours = 0.2;
    d.top_artists[0].minutes = 12;
    d.overview.avg_hours_per_active_day = 0.25;
    d.long_forms!.minutes = 45;
    d.obsessions.longest_sessions![0].hours = 0.4;
    expect(cardFacts("top-artist", d, "pl")).toMatchObject({ hours: null, minutes: 12 });
    expect(cardFacts("minutes", d, "pl")).toMatchObject({ hoursPerDay: null, minutesPerDay: 15 });
    expect(cardFacts("long-forms", d, "pl")).toMatchObject({ hours: null, minutes: 45 });
    expect(cardFacts("obsessions", d, "pl")).toMatchObject({ hours: null, minutes: 24 });
    // a variant with {hours} is then not eligible, one with {minutes} is
    const pool = [v("{hours} godz.", { card: "obsessions", weight: 9 }), v("{minutes} min", { card: "obsessions" })];
    expect(pick(pool, d).obsessions?.headline).toBe("24 min");
    d.obsessions.longest_sessions![0].hours = 3.5;
    expect(cardFacts("obsessions", d, "pl")).toMatchObject({ hours: 3.5, minutes: 210 });
    expect(pick(pool, d).obsessions?.headline).toBe("3,5 godz.");
  });

  it("the first track's artist rank has no value when the card hides the rank", () => {
    const d = clone();
    d.first_track!.artist_rank = 4;
    expect(cardFacts("first-track", d, "pl")!.artistRank).toBe(4);
    d.first_track!.artist_rank = 0;
    expect(cardFacts("first-track", d, "pl")!.artistRank).toBeNull();
    d.first_track!.artist_rank = null;
    expect(cardFacts("first-track", d, "pl")!.artistRank).toBeNull();
  });

  it("the top artist's share is written the way card 06 writes it", () => {
    const d = clone();
    const sub = (lang: Lang) => pick([v("{sharePct}%", { card: "top-artist", slot: "sub" })], d, lang)["top-artist"]?.sub;
    d.overview.valid_plays = 1000;
    d.top_artists[0].plays = 170;
    expect(sub("pl")).toBe("17%");
    expect(sub("en")).toBe("17.0%");
    d.top_artists[0].plays = 169;
    expect(sub("pl")).toBe("16,9%");
    expect(sub("en")).toBe("16.9%");
  });

  it("a fact function that throws leaves that card with its own text and the others picked", () => {
    const d = clone();
    (d.top_guest!.guests[0] as { hosts: unknown }).hosts = undefined;
    expect(cardFacts("top-guest", d, "pl")).toBeNull();
    const got = pick([v("A"), v("B", { card: "comebacks" })], d);
    expect(got).toEqual({ comebacks: { headline: "B" } });
  });
});

describe("when", () => {
  const holds = (when: Record<string, Condition>, data = base) => headline([v("A", { when })], data) === "A";

  it("an empty when always holds", () => {
    expect(holds({})).toBe(true);
  });

  it("a flag", () => {
    const own = base.top_guest!.guests[0].own_plays;
    expect(holds({ guestOnly: own === 0 })).toBe(true);
    expect(holds({ guestOnly: own !== 0 })).toBe(false);
  });

  it("an exact number and a range, ends included", () => {
    const d = guestPlays(40);
    expect(holds({ plays: 40 }, d)).toBe(true);
    expect(holds({ plays: 41 }, d)).toBe(false);
    expect(holds({ plays: { min: 40 } }, d)).toBe(true);
    expect(holds({ plays: { max: 40 } }, d)).toBe(true);
    expect(holds({ plays: { min: 10, max: 39 } }, d)).toBe(false);
    expect(holds({ plays: { min: 41 } }, d)).toBe(false);
  });

  it("a word, exact and from a list", () => {
    const d = clone();
    d.top_artists[0].primary_genre_en = "Techno";
    expect(holds({ topGenre: "techno" }, d)).toBe(true);
    expect(holds({ topGenre: "house" }, d)).toBe(false);
    expect(holds({ topGenre: { in: ["house", "techno"] } }, d)).toBe(true);
    expect(holds({ topGenre: { in: ["house", "rap"] } }, d)).toBe(false);
  });

  it("a number from a list", () => {
    expect(holds({ plays: { in: [3, 40] } }, guestPlays(40))).toBe(true);
    expect(holds({ plays: { in: [3, 41] } }, guestPlays(40))).toBe(false);
  });

  it("all conditions must hold", () => {
    const d = guestPlays(40);
    expect(holds({ plays: { min: 10 }, year: d.meta.year }, d)).toBe(true);
    expect(holds({ plays: { min: 10 }, year: d.meta.year + 1 }, d)).toBe(false);
  });

  it("a null or malformed condition does not hold and does not throw", () => {
    const bad = [null, undefined, {}, { in: null }, { in: "techno" }, { min: "3" }, { from: 3 }, [], () => true] as unknown as Condition[];
    for (const cond of bad) {
      expect(matches({ plays: cond }, { plays: 40 }), String(JSON.stringify(cond))).toBe(false);
      expect(holds({ plays: cond })).toBe(false);
    }
    expect(matches(null as unknown as Record<string, Condition>, { plays: 40 })).toBe(false);
    // a variant with no `when` at all is read as always matching, and a broken variant does not break the rest
    const pool = [null, { card: "top-guest" }, { ...v("no when"), when: undefined }] as unknown as CopyVariant[];
    expect(headline(pool)).toBe("no when");
  });

  it("an empty-string fact has no value", () => {
    expect(matches({ topGenre: "" }, { topGenre: "" })).toBe(false);
    expect(fillText("{title}!", { title: "" }, "pl")).toBeNull();
  });

  it("a fact with no value never matches", () => {
    const d = clone();
    d.top_artists[0].primary_genre_en = "";
    expect(holds({ topGenre: "techno" }, d)).toBe(false);
    expect(holds({ topGenre: { in: [""] } }, d)).toBe(false);
  });
});

describe("the choice", () => {
  it("the highest matching weight wins", () => {
    const d = guestPlays(40);
    const pool = [v("low", { weight: 1 }), v("high", { weight: 5 }), v("highest, no match", { weight: 9, when: { plays: { min: 100 } } }), v("mid", { weight: 3 })];
    expect(headline(pool, d)).toBe("high");
    expect(headline([...pool].reverse(), d)).toBe("high");
  });

  const TEN = Array.from({ length: 10 }, (_, i) => v(`Variant ${i}`));

  it("equal weights: the same listener always gets the same text, whatever the order of the pool", () => {
    const first = headline(TEN);
    expect(first).toMatch(/^Variant \d$/);
    expect(headline(TEN)).toBe(first);
    expect(headline([...TEN].reverse())).toBe(first);
    expect(headline(TEN, clone())).toBe(first);
  });

  it("equal weights: different listeners get different texts", () => {
    const picks = Array.from({ length: 12 }, (_, i) => {
      const d = clone();
      d.top_artists[0].name = `Listener ${i}`;
      d.overview.valid_plays += i;
      return headline(TEN, d);
    });
    expect(new Set(picks).size).toBeGreaterThanOrEqual(4);
    // each part of the seed counts: the year, a top-3 artist, the plays
    const changed = [
      (d: WrappedDataset) => void (d.meta.year += 1),
      (d: WrappedDataset) => void (d.top_artists[2].name += "!"),
      (d: WrappedDataset) => void (d.overview.valid_plays += 1),
    ].map((change) => {
      const d = clone();
      change(d);
      return Array.from({ length: 6 }, (_, i) => headline(TEN.map((x) => ({ ...x, text: `${x.text} of set ${i}` })), d)).join();
    });
    const same = Array.from({ length: 6 }, (_, i) => headline(TEN.map((x) => ({ ...x, text: `${x.text} of set ${i}` })))).join();
    for (const other of changed) expect(other).not.toBe(same);
  });

  it("the tie-break differs between slots and cards", () => {
    const slots = ["top-guest", "comebacks", "rise", "drop", "searched", "most-loyal", "long-forms", "loop-of-year"];
    const pool = slots.flatMap((card) => Array.from({ length: 10 }, (_, i) => v(`${i}`, { card, when: {}, text: `${card} ${i}` })));
    const got = pick(pool);
    const indexes = slots.map((card) => got[card]!.headline!.split(" ")[1]);
    expect(new Set(indexes).size).toBeGreaterThan(1);
  });

  it("no text twice in one result: the next best is taken", () => {
    const pool = [
      v("Zero hamulców", { card: "top-guest", weight: 5 }),
      v("Zero hamulców", { card: "comebacks", weight: 5 }),
      v("Coś innego", { card: "comebacks", weight: 1 }),
      v("zero hamulców ", { card: "rise", slot: "sub", weight: 5 }),
    ];
    const got = pick(pool);
    // top-guest comes first in the story
    expect(got["top-guest"]?.headline).toBe("Zero hamulców");
    expect(got.comebacks?.headline).toBe("Coś innego");
    // the only variant of this slot is used up: the card keeps its own text
    expect(got.rise?.sub).toBeUndefined();
  });

  it("two slots of one card do not share a text", () => {
    const got = pick([v("Raz"), v("Raz", { slot: "sub" })]);
    expect(got["top-guest"]).toEqual({ headline: "Raz" });
  });

  it("repeats are judged on the filled text", () => {
    const d = clone();
    d.comebacks![0].name = d.top_guest!.guests[0].name;
    const got = pick([v("{guest} znowu"), v("{artist} znowu", { card: "comebacks" })], d);
    expect(got["top-guest"]?.headline).toBe(`${d.top_guest!.guests[0].name} znowu`);
    expect(got.comebacks).toBeUndefined();
  });

  it("the result does not depend on the order of the pool", () => {
    const cards = ["top-guest", "comebacks", "rise", "drop", "searched", "most-loyal"];
    const pool = cards.flatMap((card) => [
      ...Array.from({ length: 6 }, (_, i) => v(`Shared ${i}`, { card })),
      ...Array.from({ length: 3 }, (_, i) => v(`Sub ${i}`, { card, slot: "sub", weight: i % 2 })),
      v(`Heavy of ${card}`, { card, weight: 3, when: { yearPlays: { min: 1 } } }),
    ]);
    const first = pick(pool);
    expect(Object.keys(first)).toHaveLength(cards.length);
    expect(pick([...pool].reverse())).toEqual(first);
    // a fixed shuffle
    const shuffled = pool.map((x, i) => ({ x, k: (i * 7919) % 31 })).sort((a, b) => a.k - b.k).map((e) => e.x);
    expect(pick(shuffled)).toEqual(first);
  });

  it("only the shown cards take part, in the order given", () => {
    const pool = [v("A", { card: "top-guest" }), v("A", { card: "comebacks" })];
    expect(pick(pool, base, "pl", "roast", ["intro", "comebacks", "summary"])).toEqual({ comebacks: { headline: "A" } });
  });

  it("tone: a variant is used in its own tone, or in both", () => {
    const pool = [v("classic only", { tone: "classic", weight: 9 }), v("roast only", { tone: "roast", weight: 9 }), v("either", { tone: "both", weight: 1 })];
    expect(headline(pool, base, "pl", "classic")).toBe("classic only");
    expect(headline(pool, base, "pl", "roast")).toBe("roast only");
    expect(headline([pool[0]], base, "pl", "roast")).toBeUndefined();
    expect(headline([pool[0], pool[2]], base, "pl", "roast")).toBe("either");
  });

  it("the pool of the language is used when none is given", () => {
    expect(chooseCopy(base, "pl", "roast", STORY_ORDER)).toEqual(chooseCopy(base, "pl", "roast", STORY_ORDER, POOL_PL));
  });
});

describe("placeholders", () => {
  it("names, numbers the way the cards write them, the year without grouping", () => {
    const d = guestPlays(12345);
    const name = d.top_guest!.guests[0].name;
    expect(headline([v("{guest}: {plays} w {year}")], d, "pl")).toBe(`${name}: 12\u00a0345 w ${d.meta.year}`);
    expect(headline([v("{guest}: {plays} in {year}")], d, "en")).toBe(`${name}: 12,345 in ${d.meta.year}`);
  });

  it("a fraction keeps one decimal in the language's notation", () => {
    const d = clone();
    d.top_artists[0].hours = 34.56;
    const sub = (lang: Lang) => pick([v("{hours}", { card: "top-artist", slot: "sub" })], d, lang)["top-artist"]?.sub;
    expect(sub("pl")).toBe("34,6");
    expect(sub("en")).toBe("34.6");
  });

  it("a value is put in as it is: braces, bars and $& in a name are not read again", () => {
    const d = clone();
    for (const name of ["{year}", "A|B|C", "{plays|x|y|z}", "$& and $1 and $$", "}{", "a {guest} b"]) {
      d.top_guest!.guests[0].name = name;
      expect(headline([v("Gość: {guest}, {plays}")], d)).toBe(`Gość: ${name}, ${d.top_guest!.guests[0].plays}`);
    }
  });

  it("zero is a value: it is written, and takes the form for many", () => {
    const d = guestPlays(40);
    d.top_guest!.guests[0].own_plays = 0;
    expect(headline([v("{ownPlays} {ownPlays|raz|razy|razów}")], d, "pl")).toBe("0 razów");
    expect(headline([v("{ownPlays} {ownPlays|play|plays}")], d, "en")).toBe("0 plays");
    expect(headline([v("A", { when: { ownPlays: 0 } })], d)).toBe("A");
    expect(headline([v("A", { when: { ownPlays: { max: 0 } } })], d)).toBe("A");
  });

  it("plural forms need a whole number", () => {
    expect(fillText("{hours|godzina|godziny|godzin}", { hours: 3.5 }, "pl")).toBeNull();
    expect(fillText("{hours|godzina|godziny|godzin}", { hours: 3 }, "pl")).toBe("godziny");
  });

  it("a variant whose placeholder has no value is not eligible", () => {
    const d = clone();
    d.top_guest!.guests[0].hosts = [];
    const pool = [v("{guest} u {host}", { weight: 9 }), v("{guest} bez gospodarza", { weight: 1 })];
    expect(headline(pool, d)).toBe(`${d.top_guest!.guests[0].name} bez gospodarza`);
    expect(headline([pool[0]], d)).toBeUndefined();
    expect(headline(pool, base)).toBe(`${base.top_guest!.guests[0].name} u ${base.top_guest!.guests[0].hosts[0].name}`);
  });

  it("an unknown placeholder or a flag as a placeholder makes the variant ineligible", () => {
    expect(headline([v("{nobody} tu")])).toBeUndefined();
    expect(headline([v("{guestOnly} tu")])).toBeUndefined();
  });

  it("Polish plural forms: 1, 2–4, 5 and more", () => {
    const text = "{plays} {plays|raz|razy|razów}";
    const of = (n: number) => headline([v(text)], guestPlays(n), "pl");
    expect(of(1)).toBe("1 raz");
    expect(of(2)).toBe("2 razy");
    expect(of(4)).toBe("4 razy");
    expect(of(5)).toBe("5 razów");
    expect(of(12)).toBe("12 razów");
    expect(of(21)).toBe("21 razów");
    expect(of(22)).toBe("22 razy");
    expect(of(112)).toBe("112 razów");
  });

  it("English plural forms: one, many", () => {
    const of = (n: number) => headline([v("{plays} {plays|guest spot|guest spots}")], guestPlays(n), "en");
    expect(of(1)).toBe("1 guest spot");
    expect(of(2)).toBe("2 guest spots");
    expect(of(11)).toBe("11 guest spots");
  });

  it("plural forms that do not fit the language make the variant ineligible", () => {
    expect(headline([v("{plays|raz|razy}")], base, "pl")).toBeUndefined();
    expect(headline([v("{plays|a|b|c}")], base, "en")).toBeUndefined();
    expect(headline([v("{guest|a|b|c}")], base, "pl")).toBeUndefined();
  });
});

describe("validatePool", () => {
  const errors = (variant: CopyVariant, lang: Lang = "pl") => validatePool([variant], lang);

  it("accepts a well-formed pool", () => {
    const pool = [
      v("{guest}: {plays} {plays|raz|razy|razy} w {year}", { when: { plays: { min: 5, max: 90 }, guestOnly: true, topGenre: { in: ["techno", "house"] }, year: 2026 } }),
      v("Bez warunków", { slot: "sub", tone: "classic" }),
      v("{artist} wraca {returns} {returns|raz|razy|razy}", { card: "comebacks", tone: "roast", when: { nightSharePct: { min: 20 }, firstYear: false } }),
    ];
    expect(validatePool(pool, "pl")).toEqual([]);
    expect(validatePool([v("{plays} {plays|play|plays}")], "en")).toEqual([]);
  });

  it("rejects an unknown card", () => {
    expect(errors(v("A", { card: "nope" }))).toEqual(['#0 (nope/headline): unknown card "nope"']);
    expect(errors(v("A", { card: "intro" }))).toHaveLength(1);
    expect(errors(v("A", { card: "toString" }))).toHaveLength(1);
  });

  it("rejects a slot the card does not have", () => {
    expect(errors(v("A", { slot: "footer" }))).toEqual(['#0 (top-guest/footer): unknown slot "footer"']);
    // top-tracks has a headline only
    expect(errors(v("A", { card: "top-tracks", slot: "sub" }))).toHaveLength(1);
  });

  it("rejects an unknown fact in when, and another card's fact", () => {
    expect(errors(v("A", { when: { mood: true } }))).toEqual(['#0 (top-guest/headline): unknown fact "mood" in when']);
    expect(errors(v("A", { when: { sameAsCard11: true } }))).toHaveLength(1);
    expect(errors(v("A", { card: "most-loyal", when: { sameAsCard11: true } }))).toEqual([]);
  });

  it("rejects an unknown placeholder, and another card's placeholder", () => {
    expect(errors(v("{who} tu był"))).toEqual(['#0 (top-guest/headline): unknown placeholder "{who}"']);
    expect(errors(v("{title}"))).toHaveLength(1);
    expect(errors(v("{title}", { card: "first-track" }))).toEqual([]);
  });

  it("rejects a condition that does not fit the fact", () => {
    expect(errors(v("A", { when: { guestOnly: 1 } }))).toHaveLength(1);
    expect(errors(v("A", { when: { plays: "many" } }))).toHaveLength(1);
    expect(errors(v("A", { when: { plays: true } }))).toHaveLength(1);
    expect(errors(v("A", { when: { plays: {} } }))).toHaveLength(1);
    expect(errors(v("A", { when: { plays: { from: 3 } as unknown as Condition } }))).toHaveLength(1);
    expect(errors(v("A", { when: { plays: { in: ["a"] } } }))).toHaveLength(1);
    expect(errors(v("A", { when: { topGenre: { min: 3 } } }))).toHaveLength(1);
    expect(errors(v("A", { when: { topGenre: { in: [] } } }))).toHaveLength(1);
    // a name or a date is for the text, not for conditions
    expect(errors(v("A", { when: { guest: "Kizo" } }))).toHaveLength(1);
  });

  it("rejects a flag or a word as a placeholder", () => {
    expect(errors(v("{guestOnly}"))).toHaveLength(1);
    expect(errors(v("{topGenre}"))).toHaveLength(1);
  });

  it("rejects plural forms that do not fit the language or the fact", () => {
    expect(errors(v("{plays|raz|razy}"), "pl")).toHaveLength(1);
    expect(errors(v("{plays|play|plays|plays}"), "en")).toHaveLength(1);
    expect(errors(v("{plays|raz||razy}"), "pl")).toHaveLength(1);
    expect(errors(v("{guest|a|b|c}"), "pl")).toHaveLength(1);
    expect(errors(v("{year|rok|lata|lat}"), "pl")).toHaveLength(1);
    // hours can have a fraction, so no plural forms; the whole-number minutes can
    expect(errors(v("{hours|godzina|godziny|godzin}", { card: "obsessions" }), "pl")).toEqual(['#0 (obsessions/headline): plural forms need a whole number, "{hours}" can have a fraction']);
    expect(errors(v("{hours|hour|hours}", { card: "top-artist", slot: "sub" }), "en")).toHaveLength(1);
    expect(errors(v("{nightSharePct|a|b|c}"), "pl")).toHaveLength(1);
    expect(errors(v("{minutes} {minutes|minuta|minuty|minut}", { card: "obsessions" }), "pl")).toEqual([]);
    expect(errors(v("{hours} godz.", { card: "obsessions", when: { hours: { min: 2.5 } } }), "pl")).toEqual([]);
  });

  it("rejects an unknown tone, a weight that is not a number, an empty text, stray braces, a text too long", () => {
    expect(errors(v("A", { tone: "mean" as Tone }))).toHaveLength(1);
    expect(errors(v("A", { weight: Number.NaN }))).toHaveLength(1);
    expect(errors(v("  "))).toHaveLength(1);
    expect(errors(v("{guest tu"))).toHaveLength(1);
    expect(errors(v("{guest name}"))).toHaveLength(1);
    expect(errors(v("x".repeat(CARD_COPY["top-guest"].slots.headline + 1)))).toHaveLength(1);
    expect(errors(v("x".repeat(CARD_COPY["top-guest"].slots.headline)))).toEqual([]);
  });

  it("names every problem with the variant's place in the file", () => {
    const got = validatePool([v("fine"), v("{who}", { when: { mood: true } })], "pl");
    expect(got).toHaveLength(2);
    for (const line of got) expect(line.startsWith("#1 (top-guest/headline): ")).toBe(true);
  });
});

describe("the slot catalogue (docs/pula-tekstow-sloty.md)", () => {
  const doc = readFileSync("docs/pula-tekstow-sloty.md", "utf8");
  const KIND = { number: "liczba", decimal: "ułamek", year: "rok", flag: "flaga", word: "słowo", text: "tekst" } as const;
  /** The fact rows of a part of the document: name → kind. */
  const factRows = (part: string) => Object.fromEntries([...part.matchAll(/^\| `(\w+)` \| (liczba|ułamek|rok|flaga|słowo|tekst) \|/gm)].map((m) => [m[1], m[2]]));
  const declared = (facts: Record<string, keyof typeof KIND>) => Object.fromEntries(Object.entries(facts).map(([name, kind]) => [name, KIND[kind]]));

  it("lists the common facts with their kinds", () => {
    const part = doc.slice(doc.indexOf("## 2. Fakty wspólne"), doc.indexOf("## 3. "));
    expect(factRows(part)).toEqual(declared(COMMON_FACTS));
  });

  it("has a section for every middle card, in story order, with its slots, limits and facts", () => {
    const sections = doc.slice(doc.indexOf("## 4. Karty")).split(/^### /m).slice(1);
    expect(sections.map((x) => x.split("\n")[0].trim())).toEqual([...MIDDLE_CARDS]);
    for (const section of sections) {
      const card = section.split("\n")[0].trim();
      const def = CARD_COPY[card];
      const slotLine = section.split("\n").find((line) => /^Slot(y)?: /.test(line)) ?? "";
      const slots = Object.fromEntries([...slotLine.matchAll(/`(\w+)` \([^)]*limit (\d+)\)/g)].map((m) => [m[1], Number(m[2])]));
      expect(slots, card).toEqual(def.slots);
      expect(factRows(section), card).toEqual(declared(def.facts));
    }
  });
});
