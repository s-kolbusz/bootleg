import json
import re
from collections import Counter, defaultdict
from datetime import datetime
from statistics import median

from sklearn.cluster import KMeans
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import Normalizer

MONTHS = {
    "sty": 1, "lut": 2, "mar": 3, "kwi": 4, "maj": 5, "cze": 6,
    "lip": 7, "sie": 8, "wrz": 9, "paź": 10, "paz": 10, "lis": 11, "gru": 12,
}
DAYS = ["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Nd"]


def bpm_bucket(bpm):
    if not bpm:
        return ""
    if bpm < 85:
        return "slow_downtempo"
    if bpm < 105:
        return "mid_slow_groove"
    if bpm < 122:
        return "midtempo_upbeat"
    if bpm < 136:
        return "club_dance_tempo"
    return "fast_high_energy"


with open("ytm-2026.json", encoding="utf-8") as f:
    raw = json.load(f)
with open("metadata_cache.json", encoding="utf-8") as f:
    cache = json.load(f)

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

mb = cache.get("mb_artists", {})
dz_map = cache.get("dz_tracks", {})

get_tags = lambda a: mb.get(a, [])
get_dz = lambda t, a: dz_map.get(f"{a} ||| {t}", {})

# Klastrowanie TF-IDF + SVD + KMeans (zero PyTorcha, ~30 MB RAM)
cluster_items, docs = [], []
for (title, artist), count in tracks_cnt.most_common(500):
    tags = get_tags(artist)
    dz = get_dz(title, artist)
    if not tags and not dz.get("bpm") and not dz.get("year"):
        continue
    tokens = list(tags)
    if dz.get("bpm"):
        tokens.append(bpm_bucket(dz["bpm"]))
    if dz.get("year"):
        tokens.append(f"era_{(dz['year'] // 10) * 10}s")
    if dz.get("explicit"):
        tokens.append("explicit")
    if tokens:
        cluster_items.append((title, artist, count))
        docs.append(" ".join(tokens))

track_to_cluster = {}
if len(docs) >= 20:
    X = TfidfVectorizer(ngram_range=(1, 2), min_df=1).fit_transform(docs)
    n_comp = min(20, X.shape[0] - 1, X.shape[1] - 1)
    if n_comp >= 2:
        X = TruncatedSVD(n_components=n_comp, random_state=42).fit_transform(X)
        X = Normalizer(copy=False).fit_transform(X)
    n_clusters = min(12, max(2, len(docs) // 15))
    labels = KMeans(n_clusters=n_clusters, random_state=42, n_init="auto").fit_predict(X)
    track_to_cluster = {(t, a): int(cid) for (t, a, _), cid in zip(cluster_items, labels)}

known_durations = [v["duration"] for v in dz_map.values() if v.get("duration")]
fallback_dur = int(median(known_durations)) if known_durations else 200

total_seconds = matched_dur_plays = 0
bpms_all, years_all = [], []
bpms_by_hour = defaultdict(list)
by_hour, by_wday = Counter(), Counter()
by_day, by_month, artist_days = defaultdict(list), defaultdict(list), defaultdict(set)
tag_plays, tag_tracks, tag_artists = Counter(), defaultdict(set), defaultdict(Counter)
cluster_plays = Counter()
cluster_hours, cluster_months = defaultdict(Counter), defaultdict(Counter)
cluster_tags, cluster_tracks, cluster_bpms = defaultdict(Counter), defaultdict(Counter), defaultdict(list)
night_tags, morning_tags = Counter(), Counter()

for dt, t, a in rows:
    day_str, mon_str = dt.strftime("%Y-%m-%d"), dt.strftime("%Y-%m")
    by_hour[f"{dt.hour:02d}"] += 1
    by_wday[DAYS[dt.weekday()]] += 1
    by_day[day_str].append((t, a))
    by_month[mon_str].append((t, a))
    if a:
        artist_days[a].add(day_str)

    dz = get_dz(t, a)
    if dz.get("duration"):
        total_seconds += dz["duration"]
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
        "clustered_tracks": len(track_to_cluster),
        "avg_bpm": round(sum(bpms_all) / len(bpms_all), 1) if bpms_all else None,
        "median_release_year": int(median(years_all)) if years_all else None,
        "active_days": len(by_day),
        "longest_streak_days": max_streak,
        "top10_artists_share_pct": round(100 * sum(c for _, c in artists_cnt.most_common(10)) / max(1, len(rows)), 1),
        "one_play_artists": sum(1 for c in artists_cnt.values() if c == 1),
        "date_range": [rows[0][0].isoformat(), rows[-1][0].isoformat()] if rows else [],
    },
    "microgenres": [
        {"tag": tg, "plays": c, "tracks": len(tag_tracks[tg]), "top_artists": [a for a, _ in tag_artists[tg].most_common(4)]}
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

with open("ytm-2026-enriched.json", "w", encoding="utf-8") as f:
    json.dump(summary, f, ensure_ascii=False, separators=(",", ":"))

print(f"Gotowe! Zapisano ytm-2026-enriched.json")
print(
    f"Czas: {summary['overview']['estimated_minutes']} min ({summary['overview']['estimated_hours']} h) | "
    f"Tagi: {summary['overview']['tagged_plays_pct']}% | "
    f"Mikrogatunki: {summary['overview']['total_unique_microgenres']} | "
    f"Sklastrowane utwory: {summary['overview']['clustered_tracks']} | "
    f"Śr. BPM: {summary['overview']['avg_bpm']}"
)
