import argparse
import json
import os
import re
import time
from collections import Counter, defaultdict
from datetime import datetime
from statistics import median

import requests
from sentence_transformers import SentenceTransformer
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA

MONTHS = {
    "sty": 1, "lut": 2, "mar": 3, "kwi": 4, "maj": 5, "cze": 6,
    "lip": 7, "sie": 8, "wrz": 9, "paź": 10, "paz": 10, "lis": 11, "gru": 12,
}
DAYS = ["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Nd"]

MB_HEADERS = {"User-Agent": "YTMWrappedLocal/1.0 (personal-script)"}

JUNK_TAGS = {
    "polish", "polska", "pl", "uk", "usa", "british", "american", "german",
    "french", "seen live", "favorites", "favourite", "all", "music",
}


def clean_tag(tag: str, artist: str = "") -> str | None:
    t = re.sub(r"\s+", " ", tag.strip().lower())
    if len(t) < 2 or len(t) > 40:
        return None
    if t in JUNK_TAGS or re.fullmatch(r"(19|20)\d{2}s?", t):
        return None
    if artist and t == artist.strip().lower():
        return None
    return t


def mb_get(session: requests.Session, endpoint: str, params: dict) -> dict:
    for attempt in range(3):
        try:
            r = session.get(
                f"https://musicbrainz.org/ws/2/{endpoint}",
                params={**params, "fmt": "json"},
                headers=MB_HEADERS,
                timeout=12,
            )
            if r.status_code == 503:
                time.sleep(2 * (attempt + 1))
                continue
            if r.status_code == 200:
                return r.json()
            return {}
        except Exception:
            time.sleep(1.5)
    return {}


def fetch_mb_artist_tags(session: requests.Session, artist: str) -> list[str]:
    q = f'artist:"{artist.replace(chr(34), "")}"'
    data = mb_get(session, "artist", {"query": q, "limit": 3})
    artists = data.get("artists", [])
    if not artists:
        return []
    best = artists[0]
    raw_tags = sorted(best.get("tags", []), key=lambda x: x.get("count", 0), reverse=True)
    tags = []
    for item in raw_tags:
        ct = clean_tag(item.get("name", ""), artist)
        if ct and ct not in tags:
            tags.append(ct)
        if len(tags) >= 10:
            break
    return tags


def deezer_get(session: requests.Session, url: str, params: dict | None = None) -> dict:
    for attempt in range(3):
        try:
            r = session.get(url, params=params, timeout=10)
            data = r.json()
            if isinstance(data, dict) and data.get("error", {}).get("code") == 4:
                time.sleep(2.5 * (attempt + 1))
                continue
            return data if isinstance(data, dict) else {}
        except Exception:
            time.sleep(1.0)
    return {}


def fetch_deezer_track(session: requests.Session, title: str, artist: str) -> dict:
    clean_title = re.sub(r"\s*[\(\[].*?[\)\]]", "", title).strip() or title
    query = f"{artist} {clean_title}".strip()
    search = deezer_get(session, "https://api.deezer.com/search/track", {"q": query, "limit": 3})
    items = search.get("data", [])
    if not items:
        return {}
    hit = items[0]
    tid = hit.get("id")
    detail = deezer_get(session, f"https://api.deezer.com/track/{tid}") if tid else {}
    bpm = detail.get("bpm") or 0
    release = detail.get("release_date", "")
    year = int(release[:4]) if release and release[:4].isdigit() else None
    return {
        "duration": detail.get("duration") or hit.get("duration") or 0,
        "bpm": round(float(bpm), 1) if bpm and float(bpm) > 0 else None,
        "gain": detail.get("gain"),
        "rank": detail.get("rank") or hit.get("rank"),
        "explicit": bool(detail.get("explicit_lyrics") or hit.get("explicit_lyrics")),
        "year": year,
    }


def bpm_bucket(bpm: float | None) -> str:
    if not bpm:
        return ""
    if bpm < 85:
        return "slow downtempo"
    if bpm < 105:
        return "mid-slow groove"
    if bpm < 122:
        return "midtempo upbeat"
    if bpm < 136:
        return "club dance tempo"
    return "fast high-energy bpm"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="ytm-2026.json")
    parser.add_argument("--output", default="ytm-2026-enriched.json")
    parser.add_argument("--cache", default="metadata_cache.json")
    parser.add_argument("--max-artists", type=int, default=350)
    parser.add_argument("--max-tracks", type=int, default=500)
    parser.add_argument("--clusters", type=int, default=12)
    args = parser.parse_args()

    with open(args.input, encoding="utf-8") as f:
        raw = json.load(f)

    rows = []
    for e in raw:
        m = re.search(r"(\d{1,2})\s+([a-ząćęłńóśźż]+)\.?\s+(\d{4}),\s+(\d{2}):(\d{2}):(\d{2})", e["time"], re.I)
        if not m:
            continue
        d, mon, y, H, M, S = m.groups()
        mon_num = MONTHS.get(mon.lower()[:3])
        if not mon_num:
            continue
        rows.append((datetime(int(y), mon_num, int(d), int(H), int(M), int(S)), e["title"].strip(), e["artist"].strip()))

    rows.sort(key=lambda x: x[0])
    artists_cnt = Counter(a for _, _, a in rows if a)
    tracks_cnt = Counter((t, a) for _, t, a in rows)

    cache = {"mb_artists": {}, "dz_tracks": {}}
    if os.path.exists(args.cache):
        with open(args.cache, encoding="utf-8") as f:
            cache = json.load(f)

    target_artists = [a for a, _ in artists_cnt.most_common(args.max_artists)]
    target_tracks = [(t, a) for (t, a), _ in tracks_cnt.most_common(args.max_tracks) if a]

    print(f"Wczytano {len(rows)} odtworzeń ({len(tracks_cnt)} utworów, {len(artists_cnt)} artystów).")
    print(f"Plan: {len(target_artists)} artystów (MusicBrainz) + {len(target_tracks)} utworów (Deezer).")

    session = requests.Session()
    calls = 0

    def save_cache():
        with open(args.cache, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False)

    try:
        for i, artist in enumerate(target_artists, 1):
            if artist in cache["mb_artists"]:
                continue
            cache["mb_artists"][artist] = fetch_mb_artist_tags(session, artist)
            calls += 1
            time.sleep(1.05)  # Limit MusicBrainz: 1 req/s
            if calls % 25 == 0:
                save_cache()
                print(f"  MusicBrainz artyści: {i}/{len(target_artists)}")

        dz_calls = 0
        for i, (title, artist) in enumerate(target_tracks, 1):
            key = f"{artist} ||| {title}"
            if key in cache["dz_tracks"]:
                continue
            cache["dz_tracks"][key] = fetch_deezer_track(session, title, artist)
            dz_calls += 1
            time.sleep(0.18)
            if dz_calls % 40 == 0:
                save_cache()
                print(f"  Deezer utwory (BPM/czas/rok): {i}/{len(target_tracks)}")
    finally:
        save_cache()

    def get_tags(artist: str) -> list[str]:
        return cache["mb_artists"].get(artist, [])

    def get_dz(title: str, artist: str) -> dict:
        return cache["dz_tracks"].get(f"{artist} ||| {title}", {})

    # Embeddingi + klastrowanie nastroju (tagi + BPM + dekada + explicit)
    cluster_items = []
    texts = []
    for (title, artist), count in tracks_cnt.most_common(args.max_tracks):
        tags = get_tags(artist)
        dz = get_dz(title, artist)
        if not tags and not dz.get("bpm"):
            continue
        decade = f"{(dz['year'] // 10) * 10}s" if dz.get("year") else ""
        tempo = bpm_bucket(dz.get("bpm"))
        exp = "explicit" if dz.get("explicit") else ""
        desc = f"{artist} - {title}. Genres: {', '.join(tags)}. Tempo: {tempo}. Era: {decade} {exp}".strip()
        cluster_items.append((title, artist, count, tags, dz))
        texts.append(desc)

    print(f"Liczenie embeddingów lokalnie dla {len(cluster_items)} utworów...")
    model = SentenceTransformer("paraphrase-multilingual-MiniLM-L12-v2")
    emb = model.encode(texts, normalize_embeddings=True, show_progress_bar=True)

    n_comp = min(20, emb.shape[0] - 1, emb.shape[1])
    reduced = PCA(n_components=n_comp, random_state=42).fit_transform(emb)
    n_clusters = min(args.clusters, max(2, len(cluster_items) // 15))
    labels = KMeans(n_clusters=n_clusters, random_state=42, n_init="auto").fit_predict(reduced)

    track_to_cluster = {(t, a): int(cid) for (t, a, _, _, _), cid in zip(cluster_items, labels)}

    known_durations = [v["duration"] for v in cache["dz_tracks"].values() if v.get("duration")]
    fallback_dur = int(median(known_durations)) if known_durations else 200

    # Agregacja
    total_seconds = 0
    matched_dur_plays = 0
    bpms_all = []
    bpms_by_hour = defaultdict(list)
    years_all = []
    by_hour = Counter()
    by_wday = Counter()
    by_day = defaultdict(list)
    by_month = defaultdict(list)
    artist_days = defaultdict(set)
    tag_plays = Counter()
    tag_tracks = defaultdict(set)
    tag_artists = defaultdict(Counter)
    cluster_plays = Counter()
    cluster_hours = defaultdict(Counter)
    cluster_months = defaultdict(Counter)
    cluster_tags = defaultdict(Counter)
    cluster_tracks = defaultdict(Counter)
    cluster_bpms = defaultdict(list)
    night_tags = Counter()
    morning_tags = Counter()

    for dt, t, a in rows:
        day_str = dt.strftime("%Y-%m-%d")
        mon_str = dt.strftime("%Y-%m")
        by_hour[f"{dt.hour:02d}"] += 1
        by_wday[DAYS[dt.weekday()]] += 1
        by_day[day_str].append((t, a))
        by_month[mon_str].append((t, a))
        if a:
            artist_days[a].add(day_str)

        dz = get_dz(t, a)
        dur = dz.get("duration")
        if dur:
            total_seconds += dur
            matched_dur_plays += 1
        else:
            total_seconds += fallback_dur

        if dz.get("bpm"):
            bpms_all.append(dz["bpm"])
            bpms_by_hour[f"{dt.hour:02d}"].append(dz["bpm"])
        if dz.get("year") and 1950 <= dz["year"] <= 2026:
            years_all.append(dz["year"])

        tags = get_tags(a)
        for tg in tags:
            tag_plays[tg] += 1
            tag_tracks[tg].add((t, a))
            if a:
                tag_artists[tg][a] += 1
            if dt.hour >= 23 or dt.hour < 5:
                night_tags[tg] += 1
            elif 6 <= dt.hour < 12:
                morning_tags[tg] += 1

        cid = track_to_cluster.get((t, a))
        if cid is not None:
            cluster_plays[cid] += 1
            cluster_hours[cid][dt.hour] += 1
            cluster_months[cid][mon_str] += 1
            cluster_tracks[cid][(t, a)] += 1
            if dz.get("bpm"):
                cluster_bpms[cid].append(dz["bpm"])
            for tg in tags:
                cluster_tags[cid][tg] += 1

    dates = sorted(datetime.strptime(d, "%Y-%m-%d").date() for d in by_day)
    max_streak = cur = 1 if dates else 0
    for i in range(1, len(dates)):
        cur = cur + 1 if (dates[i] - dates[i - 1]).days == 1 else 1
        max_streak = max(max_streak, cur)

    peak_day, peak_items = max(by_day.items(), key=lambda kv: len(kv[1]))
    best_day_track = max(
        ((d, t, a, c) for d, items in by_day.items() for (t, a), c in Counter(items).items()),
        key=lambda x: x[3],
    )

    max_loop, cur_loop, best_loop_track, prev = 0, 0, ("", ""), None
    for _, t, a in rows:
        cur_loop = cur_loop + 1 if (t, a) == prev else 1
        prev = (t, a)
        if cur_loop > max_loop:
            max_loop, best_loop_track = cur_loop, (t, a)

    monthly = {}
    for m_key in sorted(by_month):
        items = by_month[m_key]
        m_tags = Counter(tg for _, a in items for tg in get_tags(a))
        m_bpms = [get_dz(t, a)["bpm"] for t, a in items if get_dz(t, a).get("bpm")]
        monthly[m_key] = {
            "plays": len(items),
            "unique_artists": len({a for _, a in items if a}),
            "avg_bpm": round(sum(m_bpms) / len(m_bpms), 1) if m_bpms else None,
            "top_artists": Counter(a for _, a in items if a).most_common(8),
            "top_tracks": [[t, a, c] for (t, a), c in Counter(items).most_common(4)],
            "top_tags": m_tags.most_common(10),
        }

    clusters_out = []
    for cid, plays in cluster_plays.most_common():
        cb = cluster_bpms[cid]
        clusters_out.append({
            "id": cid,
            "plays": plays,
            "unique_tracks": len(cluster_tracks[cid]),
            "avg_bpm": round(sum(cb) / len(cb), 1) if cb else None,
            "top_tags": cluster_tags[cid].most_common(10),
            "peak_hours": [f"{h:02d}:00" for h, _ in cluster_hours[cid].most_common(3)],
            "peak_months": [m for m, _ in cluster_months[cid].most_common(2)],
            "top_tracks": [[t, a, c] for (t, a), c in cluster_tracks[cid].most_common(8)],
        })

    most_consistent = sorted(artist_days.items(), key=lambda kv: (len(kv[1]), artists_cnt[kv[0]]), reverse=True)[:15]
    binge_artists = sorted(
        [(a, artists_cnt[a], len(artist_days[a]), round(artists_cnt[a] / len(artist_days[a]), 1))
         for a in artists_cnt if artists_cnt[a] >= 15],
        key=lambda x: x[3], reverse=True,
    )[:12]

    summary = {
        "overview": {
            "total_plays": len(rows),
            "estimated_minutes": round(total_seconds / 60),
            "estimated_hours": round(total_seconds / 3600, 1),
            "exact_duration_coverage_pct": round(100 * matched_dur_plays / max(1, len(rows)), 1),
            "unique_tracks": len(tracks_cnt),
            "unique_artists": len(artists_cnt),
            "tagged_plays_pct": round(100 * sum(1 for _, _, a in rows if get_tags(a)) / max(1, len(rows)), 1),
            "total_unique_microgenres": len(tag_plays),
            "avg_bpm": round(sum(bpms_all) / len(bpms_all), 1) if bpms_all else None,
            "median_release_year": int(median(years_all)) if years_all else None,
            "active_days": len(by_day),
            "longest_streak_days": max_streak,
            "top10_artists_share_pct": round(100 * sum(c for _, c in artists_cnt.most_common(10)) / max(1, len(rows)), 1),
            "one_play_artists": sum(1 for c in artists_cnt.values() if c == 1),
            "date_range": [rows[0][0].isoformat(), rows[-1][0].isoformat()] if rows else [],
        },
        "microgenres": [
            {
                "tag": tg,
                "plays": c,
                "tracks": len(tag_tracks[tg]),
                "top_artists": [a for a, _ in tag_artists[tg].most_common(4)],
            }
            for tg, c in tag_plays.most_common(250)
        ],
        "mood_clusters": clusters_out,
        "bpm_by_hour": {h: round(sum(v) / len(v), 1) for h, v in sorted(bpms_by_hour.items()) if v},
        "release_decades": dict(sorted(Counter(f"{(y // 10) * 10}s" for y in years_all).items())),
        "top_artists": [[a, c, get_tags(a)[:5]] for a, c in artists_cnt.most_common(300)],
        "top_tracks": [
            [t, a, c, get_tags(a)[:3], get_dz(t, a).get("bpm"), get_dz(t, a).get("year"), track_to_cluster.get((t, a), -1)]
            for (t, a), c in tracks_cnt.most_common(500)
        ],
        "most_consistent_artists": [[a, len(d), artists_cnt[a]] for a, d in most_consistent],
        "binge_artists": binge_artists,
        "late_night": {
            "artists": Counter(a for dt, _, a in rows if a and (dt.hour >= 23 or dt.hour < 5)).most_common(15),
            "tags": night_tags.most_common(15),
        },
        "morning": {
            "artists": Counter(a for dt, _, a in rows if a and 6 <= dt.hour < 12).most_common(15),
            "tags": morning_tags.most_common(15),
        },
        "monthly": monthly,
        "by_hour": dict(sorted(by_hour.items())),
        "by_weekday": {d: by_wday[d] for d in DAYS},
        "peak_day": {"date": peak_day, "plays": len(peak_items), "top_artists": Counter(a for _, a in peak_items if a).most_common(5)},
        "biggest_day_binge": {"date": best_day_track[0], "title": best_day_track[1], "artist": best_day_track[2], "plays": best_day_track[3]},
        "longest_loop": {"title": best_loop_track[0], "artist": best_loop_track[1], "consecutive_plays": max_loop},
    }

    with open(args.output, "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, separators=(",", ":"))

    print(f"\nGotowe! Zapisano {args.output}")
    print(
        f"Szacowany czas: {summary['overview']['estimated_minutes']} min ({summary['overview']['estimated_hours']} h) | "
        f"Pokrycie tagami: {summary['overview']['tagged_plays_pct']}% | "
        f"Mikrogatunki: {summary['overview']['total_unique_microgenres']} | "
        f"Średnie BPM: {summary['overview']['avg_bpm']}"
    )


if __name__ == "__main__":
    main()
