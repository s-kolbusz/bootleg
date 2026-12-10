import type { Lang, WrappedDataset } from "../types/wrapped";

export interface BlendProfile {
  v: 1;
  name: string;
  year: number;
  minutes: number;
  validPlays: number;
  avgHoursPerDay: number;
  completionPct: number;
  listeningAge: number;
  ghostingPct: number;
  archetypeCode: string;
  archetypePl: string;
  archetypeEn: string;
  topArtists: { n: string; p: number; img?: string | null }[];
  topTracks: { t: string; a: string; p: number }[];
}

export interface BlendComparison {
  compatibilityPct: number;
  sharedArtists: string[];
  sharedTracks: string[];
  verdictPl: string;
  verdictEn: string;
  stats: {
    labelPl: string;
    labelEn: string;
    me: string;
    friend: string;
    winner: "me" | "friend" | "tie";
  }[];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function datasetToBlendProfile(data: WrappedDataset, name = "Ja"): BlendProfile {
  return {
    v: 1,
    name: (name || "Ja").trim().slice(0, 24),
    year: data.meta.year || 2026,
    minutes: data.overview.listened_minutes,
    validPlays: data.overview.valid_plays,
    avgHoursPerDay: data.overview.avg_hours_per_active_day,
    completionPct: data.overview.completion_rate_pct,
    listeningAge: data.competitive.listening_age,
    ghostingPct: data.competitive.ghosting_pct,
    archetypeCode: data.listening_personality.code,
    archetypePl: data.listening_personality.pl.title,
    archetypeEn: data.listening_personality.en.title,
    topArtists: data.top_artists.slice(0, 25).map((a) => ({ n: a.name, p: a.plays })),
    topTracks: data.top_tracks.slice(0, 10).map((t) => ({ t: t.title, a: t.artist, p: t.plays })),
  };
}

export function encodeWrappedBlendCode(data: WrappedDataset, name = "Ja"): string {
  const profile = datasetToBlendProfile(data, name);
  return toBase64Url(JSON.stringify(profile));
}

export function decodeWrappedBlendCode(rawInput: string): BlendProfile | null {
  try {
    let code = rawInput.trim();
    if (!code) return null;
    if (code.includes("blend=")) {
      const m = code.match(/[?&#]blend=([A-Za-z0-9\-_]+)/);
      if (m) code = m[1];
    }
    const parsed = JSON.parse(fromBase64Url(code)) as BlendProfile;
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.topArtists) || typeof parsed.minutes !== "number") {
      return null;
    }
    parsed.name = String(parsed.name ?? "").slice(0, 24);
    parsed.topArtists = parsed.topArtists.slice(0, 25);
    return parsed;
  } catch {
    return null;
  }
}

export function buildSampleFriendProfile(lang: Lang): BlendProfile {
  return {
    v: 1,
    name: lang === "pl" ? "Kuba (Demo)" : "Alex (Demo)",
    year: 2026,
    minutes: 38420,
    validPlays: 12410,
    avgHoursPerDay: 2.3,
    completionPct: 86.4,
    listeningAge: 23,
    ghostingPct: 48,
    archetypeCode: "FNLD",
    archetypePl: "Kierownik Głośnika",
    archetypeEn: "The AUX Dictator",
    topArtists: [
      { n: "Taco Hemingway", p: 420 },
      { n: "Malik Montana", p: 310 },
      { n: "Bedoes 2115", p: 280 },
      { n: "Kizo", p: 245 },
      { n: "Fred again..", p: 210 },
      { n: "Mata", p: 195 },
      { n: "PRO8L3M", p: 180 },
      { n: "Quebonafide", p: 160 },
      { n: "White 2115", p: 150 },
      { n: "Kaz Bałagane", p: 142 },
      { n: "Pezet", p: 120 },
      { n: "Oki", p: 112 },
    ],
    topTracks: [
      { t: "Plain Jane", a: "Malik Montana", p: 31 },
      { t: "1-800-OŚWIECENIE", a: "Taco Hemingway", p: 26 },
      { t: "Wendy Darling", a: "Pezet", p: 21 },
    ],
  };
}

export function computeBlendComparison(me: BlendProfile, friend: BlendProfile, lang: Lang = "pl"): BlendComparison {
  const meArtMap = new Map<string, number>();
  me.topArtists.forEach((a, idx) => meArtMap.set(a.n.toLowerCase(), 25 - idx));

  const sharedArtists: string[] = [];
  let weightedScore = 0;
  let maxPossible = 0;
  for (let i = 0; i < 15; i++) {
    maxPossible += 25 - i;
  }

  friend.topArtists.forEach((fa, idx) => {
    const key = fa.n.toLowerCase();
    const myRankWeight = meArtMap.get(key);
    if (myRankWeight !== undefined) {
      sharedArtists.push(fa.n);
      weightedScore += Math.min(myRankWeight, 25 - idx) * 1.45;
    }
  });

  const meTracks = new Set(me.topTracks.map((t) => `${t.t.toLowerCase()}::${t.a.toLowerCase()}`));
  const sharedTracks: string[] = [];
  for (const ft of friend.topTracks) {
    if (meTracks.has(`${ft.t.toLowerCase()}::${ft.a.toLowerCase()}`)) {
      sharedTracks.push(`${ft.a} - ${ft.t}`);
      weightedScore += 14;
    }
  }

  const rawPct = Math.round((weightedScore / Math.max(1, maxPossible)) * 100);
  const compatibilityPct = Math.max(12, Math.min(99, rawPct + (sharedArtists.length > 0 ? 12 : 0)));

  let verdictPl = "";
  let verdictEn = "";
  if (compatibilityPct >= 75) {
    verdictPl = "Jedno auto, jeden kabel AUX. Kolejka utworów raczej bez negocjacji.";
    verdictEn = "Same car, zero fight over the queue. Practically the same playlist.";
  } else if (compatibilityPct >= 45) {
    verdictPl = "Na wspólną podróż będzie co puścić, choć po 23:00 gusta się rozchodzą.";
    verdictEn = "Solid road-trip overlap, though after 11 PM your queues split up fast.";
  } else {
    verdictPl = "Dwa różne muzyczne światy. Przydadzą się dwie pary słuchawek.";
    verdictEn = "Two totally different sonic worlds. Bring two pairs of headphones.";
  }

  const winnerNum = (a: number, b: number): "me" | "friend" | "tie" =>
    a === b ? "tie" : a > b ? "me" : "friend";

  return {
    compatibilityPct,
    sharedArtists: sharedArtists.slice(0, 8),
    sharedTracks: sharedTracks.slice(0, 4),
    verdictPl,
    verdictEn,
    stats: [
      {
        labelPl: "Minuty",
        labelEn: "Minutes",
        me: `${me.minutes.toLocaleString(lang === "pl" ? "pl-PL" : "en-US").replace(/ /g, "\u00a0")} min`,
        friend: `${friend.minutes.toLocaleString(lang === "pl" ? "pl-PL" : "en-US").replace(/ /g, "\u00a0")} min`,
        winner: winnerNum(me.minutes, friend.minutes),
      },
      {
        labelPl: "Średnio dziennie",
        labelEn: "Avg / day",
        me: `${lang === "pl" ? String(me.avgHoursPerDay).replace(".", ",") : me.avgHoursPerDay} h`,
        friend: `${lang === "pl" ? String(friend.avgHoursPerDay).replace(".", ",") : friend.avgHoursPerDay} h`,
        winner: winnerNum(me.avgHoursPerDay, friend.avgHoursPerDay),
      },
      {
        labelPl: "Utwory >30 s",
        labelEn: "Completed >30s",
        me: `${lang === "pl" ? String(me.completionPct).replace(".", ",") : me.completionPct}%`,
        friend: `${lang === "pl" ? String(friend.completionPct).replace(".", ",") : friend.completionPct}%`,
        winner: winnerNum(me.completionPct, friend.completionPct),
      },
      {
        labelPl: "Wiek muzyczny",
        labelEn: "Listening Age",
        me: me.listeningAge > 0 ? (lang === "pl" ? `${me.listeningAge} ${plYears(me.listeningAge)}` : `${me.listeningAge} yrs`) : "—",
        friend: friend.listeningAge > 0 ? (lang === "pl" ? `${friend.listeningAge} ${plYears(friend.listeningAge)}` : `${friend.listeningAge} yrs`) : "—",
        winner: "tie",
      },
    ],
  };
}

/** "rok" / "lata" / "lat" (age 0 is shown as a dash by the caller). */
function plYears(n: number): string {
  if (n === 1) return "rok";
  const m10 = n % 10;
  const m100 = n % 100;
  return m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14) ? "lata" : "lat";
}
