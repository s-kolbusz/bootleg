import { describe, expect, it } from "vitest";
import { computeTiming, countLoopControl, minutesReport, type TimingInput } from "./timing";

type E = { at: number; music?: boolean; rec?: number; id?: string };
/** Timeline in seconds from 0. */
function input(list: E[]): TimingInput {
  return {
    t: list.map((x) => x.at * 1000),
    isMusic: list.map((x) => x.music ?? true),
    recording: list.map((x) => x.rec ?? -1),
    videoId: list.map((x, i) => x.id ?? `v${i}`),
  };
}
const yt = (sec: number) => ({ sec, source: "youtube" as const });

describe("computeTiming", () => {
  it("tracks every 200 s with a known 200 s length: plays, one session", () => {
    const list = [0, 200, 400, 600].map((at) => ({ at, id: "same" }));
    const rows = computeTiming(input(list), new Map([["same", yt(200)]]));
    expect(rows.map((r) => r.kind)).toEqual(["play", "play", "play", "play"]);
    expect(rows.slice(0, 3).map((r) => r.listenedSec)).toEqual([200, 200, 200]);
    expect(new Set(rows.map((r) => r.session)).size).toBe(1);
    expect(rows[3]).toMatchObject({ gapSec: -1, listenedSec: 200, estimated: true });
  });

  it("20 s to the next entry is a skip", () => {
    const rows = computeTiming(input([{ at: 0 }, { at: 20 }, { at: 220 }]), new Map());
    expect(rows[0].kind).toBe("skip");
    expect(rows[0].listenedSec).toBe(20);
  });

  it("last entry of the day: the listener median, estimated, new session", () => {
    const day = [0, 180, 360, 540].map((at) => ({ at }));
    const rows = computeTiming(input([...day, { at: 540 + 8 * 3600 }]), new Map());
    expect(rows[3]).toMatchObject({ kind: "play", listenedSec: 180, estimated: true, durationSource: "listener-median" });
    expect(rows[4].session).toBe(rows[3].session + 1);
  });

  it("a background video between two tracks does not cut the gap", () => {
    const one = computeTiming(input([{ at: 0, id: "a" }, { at: 150, music: false }, { at: 200, id: "b" }]), new Map([["a", yt(200)]]));
    expect(one[0]).toMatchObject({ gapSec: 200, listenedSec: 200, background: true });
    const two = computeTiming(input([{ at: 0, id: "a" }, { at: 100, music: false }, { at: 150, music: false }, { at: 200, id: "b" }]), new Map([["a", yt(200)]]));
    expect(two[0].gapSec).toBe(200);
    expect(two).toHaveLength(2);
  });

  it("a video before a long pause does cut the gap", () => {
    const rows = computeTiming(input([{ at: 0, id: "a" }, { at: 100, music: false }, { at: 1000, id: "b" }]), new Map([["a", yt(200)]]));
    expect(rows[0]).toMatchObject({ gapSec: 100, listenedSec: 100, background: false });
  });

  it("loops: k = round(gap/length) in 3-8, within 10 s", () => {
    const rows = computeTiming(input([{ at: 0, id: "a" }, { at: 721, id: "b" }, { at: 721 + 630, id: "a" }, { at: 721 + 630 + 630 }]), new Map([["a", yt(180)]]));
    expect(rows[0]).toMatchObject({ kind: "loop", loopCount: 4, loopExtraSec: 540, listenedSec: 180 });
    expect(rows[2]).toMatchObject({ kind: "play", loopCount: 0, listenedSec: 180 });
  });

  it("long forms need a known length over 20 min", () => {
    const k = new Map([["set", yt(3600)]]);
    const same = computeTiming(input([{ at: 0, id: "set" }, { at: 1500 }]), k);
    expect(same[0]).toMatchObject({ kind: "long", listenedSec: 1500, estimated: false });
    const end = computeTiming(input([{ at: 0, id: "set" }, { at: 2400 }]), k);
    expect(end[0]).toMatchObject({ kind: "long", listenedSec: 3600, estimated: true });
    const unknown = computeTiming(input([{ at: 0 }, { at: 180 }, { at: 360 }, { at: 540 }, { at: 3540 }]), new Map());
    expect(unknown[3]).toMatchObject({ kind: "play", listenedSec: 180 });
  });

  it("recording median needs 3 gaps of 60-600 s", () => {
    const list = [{ at: 0, rec: 1 }, { at: 240, rec: 1 }, { at: 480, rec: 1 }, { at: 720, rec: 1 }, { at: 900, rec: 2 }, { at: 1100, rec: 2 }];
    const rows = computeTiming(input(list), new Map());
    expect(rows[0]).toMatchObject({ durationSec: 240, durationSource: "recording-median" });
    expect(rows[4].durationSource).toBe("listener-median");
  });

  it("a 31 min pause starts a session, 29 min does not", () => {
    const rows = computeTiming(input([{ at: 0 }, { at: 29 * 60 }, { at: 29 * 60 + 31 * 60 }]), new Map());
    expect(rows.map((r) => r.session)).toEqual([0, 0, 1]);
  });

  it("retime: a newly known length turns a play into a long form", () => {
    const list = [{ at: 0, id: "set" }, { at: 1500 }];
    expect(computeTiming(input(list), new Map())[0].kind).toBe("play");
    expect(computeTiming(input(list), new Map([["set", yt(3600)]]))[0].kind).toBe("long");
  });
});

describe("minutesReport", () => {
  it("main minutes exclude long forms and loop extras; loops with a known length are reported apart", () => {
    // loop with a known (YouTube) length and a loop with a recording-median length
    const list = [{ at: 0, id: "a", rec: 1 }, { at: 721, rec: 2 }, { at: 961, rec: 2 }, { at: 1201, rec: 2 }, { at: 1441, rec: 2 }, { at: 1441 + 961, rec: 2 }, { at: 1441 + 961 + 240 }];
    const rows = computeTiming(input(list), new Map([["a", yt(180)]]));
    expect(rows[0]).toMatchObject({ kind: "loop", durationSource: "youtube" });
    expect(rows[4]).toMatchObject({ kind: "loop", durationSource: "recording-median", loopExtraSec: 720 });
    const rep = minutesReport(rows, rows.map(() => true));
    const listened = rows.reduce((s, r) => s + r.listenedSec, 0);
    expect(rep.main).toBeCloseTo(listened / 60, 5);
    expect(rep.loopKnown).toBeCloseTo(540 / 60, 5);
    expect(rep.longForm).toBe(0);
  });

  it("capped variants and the year filter", () => {
    const rows = computeTiming(input([{ at: 0 }, { at: 500 }, { at: 700 }]), new Map());
    const rep = minutesReport(rows, [true, true, false]);
    expect(rep.capped5).toBeCloseTo((300 + 200) / 60, 5);
    expect(rep.capped10).toBeCloseTo((500 + 200) / 60, 5);
  });

  it("loop control: gaps of (k + 0.5) x length", () => {
    const rows = computeTiming(input([{ at: 0, id: "a" }, { at: 630 }, { at: 830 }]), new Map([["a", yt(180)]]));
    expect(countLoopControl(rows)).toBe(1);
  });
});
