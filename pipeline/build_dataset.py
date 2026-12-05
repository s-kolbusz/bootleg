import json
import os
from collections import Counter, defaultdict
from datetime import datetime
from statistics import median

from microgenres_v2 import CITY_DEFS, get_artist_city, get_granular_tags, tag_display_pl
from normalize import slugify
from taxonomy import MICROGENRE_DEFS, resolve_artist_microgenres

DAYS_PL = ["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Nd"]
DAYS_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

AGGRESSIVE_SCENES = {"polish_street_trap", "hard_peak_techno", "uk_grime_drill", "polish_club_rap"}
SOFT_SCENES = {"rnb_soul_pop", "indie_folk_chamber", "polish_indie_alt", "barber_beats_lofi"}


def has_local_file(rel_path: str, min_bytes: int = 1200) -> str | None:
    full = os.path.join("public", rel_path.lstrip("/"))
    if os.path.exists(full) and os.path.getsize(full) > min_bytes:
        return rel_path
    return None


def artist_image_path(artist: str) -> str | None:
    return has_local_file(f"/media/artists/{slugify(artist)}.jpg")


def track_cover_path(artist: str, title: str) -> str | None:
    return has_local_file(f"/media/covers/{slugify(f'{artist}-{title}')}.jpg")


def track_audio_path(artist: str, title: str) -> str | None:
    return has_local_file(f"/media/audio/{slugify(f'{artist}-{title}')}.mp3", min_bytes=20000)


def compute_fan_percentile(plays: int, nb_fan: int | None) -> dict[str, str]:
    if plays >= 600 or (plays >= 400 and (nb_fan or 0) < 400_000):
        return {"pl": "Top 0,1% słuchaczy", "en": "Top 0.1% listener", "short": "TOP 0.1%"}
    if plays >= 260:
        return {"pl": "Top 0,5% słuchaczy", "en": "Top 0.5% listener", "short": "TOP 0.5%"}
    if plays >= 170:
        return {"pl": "Top 1% słuchaczy", "en": "Top 1% listener", "short": "TOP 1%"}
    if plays >= 100:
        return {"pl": "Top 2% słuchaczy", "en": "Top 2% listener", "short": "TOP 2%"}
    return {"pl": "Top 5% słuchaczy", "en": "Top 5% listener", "short": "TOP 5%"}


def build_era_name(top_tags: list[str], season_idx: int) -> dict[str, str]:
    seasons_pl = [
        "Zimowy rozruch · Słuchawki na mrozie",
        "Letnie przegrzanie · Pełen gaz",
        "Jesienny tryb nocny · Finisz roku",
    ]
    seasons_en = [
        "Winter Warm-Up · Cold Mornings",
        "Summer Overdrive · Peak Rotation",
        "Autumn Night Mode · Final Lap",
    ]
    sub_pl = " · ".join(tag_display_pl(t) for t in top_tags[:2] if t)
    sub_en = " · ".join(top_tags[:2])
    return {
        "pl": seasons_pl[season_idx],
        "en": seasons_en[season_idx],
        "sub_pl": sub_pl,
        "sub_en": sub_en,
    }


def compute_listening_personality(
    unique_artists: int,
    valid_plays: int,
    freshness_pct: float,
    fresh_2025_2026_pct: float,
    streak_days: int,
    skip_rate_pct: float,
    nocturnal_pct: float,
    late_night_share_pct: float,
    morning_share_pct: float,
    ghosting_pct: float,
    top10_share_pct: float,
    avg_hours_per_day: float,
    median_release_year: int,
) -> dict:
    artist_ratio = unique_artists / max(1, valid_plays)
    exploration_score = max(15, min(95, round(artist_ratio * 290)))
    freshness_score = max(15, min(96, round(freshness_pct)))
    loyalty_score = max(20, min(96, round((100 - skip_rate_pct) * 0.72 + min(streak_days, 40) * 0.65)))
    nocturnal_score = max(15, min(95, round(nocturnal_pct * 1.65)))

    code = (
        ("E" if exploration_score >= 50 else "F")
        + ("N" if freshness_score >= 55 else "C")
        + ("L" if loyalty_score >= 55 else "V")
        + ("D" if nocturnal_score >= 50 else "M")
    )

    completion_rate = 100.0 - skip_rate_pct
    candidates = [
        {
            "id": "serial_ghoster",
            "score": (
                (ghosting_pct - 54) * 1.4
                + (25 - top10_share_pct) * 0.7
                + (5 if unique_artists >= 1000 else 0)
            )
            if ghosting_pct >= 55 and top10_share_pct <= 24
            else -10.0,
            "pl": (
                "Koneser Jednej Randki",
                "Dajesz szansę tysiącom wykonawców. Drugą szansę? Tylko wybranym.",
            ),
            "en": (
                "Serial Artist Ghoster",
                "You hand out first listens like flyers. Second plays? Strictly invite-only.",
            ),
        },
        {
            "id": "after_hours_hunter",
            "score": (late_night_share_pct - 16) * 2.1 + (exploration_score - 50) * 0.3
            if late_night_share_pct >= 18 and exploration_score >= 55
            else -10.0,
            "pl": (
                "Nocny Łowca Brzmień",
                "Twoje najlepsze playlisty zaczynają się wtedy, gdy rozsądni ludzie idą spać.",
            ),
            "en": (
                "After-Hours Sound Hunter",
                "Your best queues start right when sensible people go to sleep.",
            ),
        },
        {
            "id": "night_owl_overthinker",
            "score": (late_night_share_pct - 20) * 2.2
            if late_night_share_pct >= 22
            else -10.0,
            "pl": (
                "Nocny Marek w Słuchawkach",
                "Po 23:00 głośnik nie cichnie - sen jest opcjonalny, kolejka nie.",
            ),
            "en": (
                "3 AM Overthinker",
                "Sleep is optional after 11 PM, the queue is not.",
            ),
        },
        {
            "id": "aux_dictator",
            "score": (completion_rate - 88) * 1.5 + (avg_hours_per_day - 2.0) * 2.5
            if completion_rate >= 90 and avg_hours_per_day >= 2.2
            else -10.0,
            "pl": (
                "Kierownik Głośnika",
                "W aucie nikt nie pyta, kto puszcza muzykę. I nikt nie ma odwagi przewinąć.",
            ),
            "en": (
                "The AUX Dictator",
                "Nobody in the car asks who gets the cord. And nobody dares hit skip.",
            ),
        },
        {
            "id": "time_traveler",
            "score": (2018 - median_release_year) * 3.0 + (30 - freshness_pct) * 0.5
            if median_release_year <= 2016 or freshness_pct <= 25
            else -10.0,
            "pl": (
                "Wehikuł Czasu",
                "Dla Ciebie muzyka osiągnęła szczyt, zanim powstał TikTok - i trudno się kłócić.",
            ),
            "en": (
                "Audio Time Traveler",
                "Music peaked before TikTok existed, and honestly, hard to argue.",
            ),
        },
        {
            "id": "release_radar_sniper",
            "score": (fresh_2025_2026_pct - 68) * 1.6
            if fresh_2025_2026_pct >= 72
            else -10.0,
            "pl": (
                "Snajper Świeżynek",
                "Zanim numer wejdzie do radia, u Ciebie jest już dawno po fazie.",
            ),
            "en": (
                "Release Radar Sniper",
                "By the time it hits radio rotation, you have already moved on.",
            ),
        },
        {
            "id": "loop_hermit",
            "score": (top10_share_pct - 38) * 1.2 + (50 - exploration_score) * 0.4
            if top10_share_pct >= 42 and exploration_score < 45
            else -10.0,
            "pl": (
                "Pustelnik na Pętli",
                "Po co szukać tysiąca artystów, skoro dziesięciu robi całą robotę?",
            ),
            "en": (
                "Certified Loop Hermit",
                "Why audition a thousand artists when ten handle the whole year?",
            ),
        },
        {
            "id": "trigger_happy_skipper",
            "score": (skip_rate_pct - 16) * 2.0
            if skip_rate_pct >= 18
            else -10.0,
            "pl": (
                "Mistrz Przycisku Dalej",
                "Jeśli bit nie wchodzi w 10 sekund, ten numer oficjalnie nie istnieje.",
            ),
            "en": (
                "Trigger-Happy Skipper",
                "If the beat does not drop in 10 seconds, the track never existed.",
            ),
        },
        {
            "id": "nonstop_marathoner",
            "score": (avg_hours_per_day - 2.6) * 5.0 + min(streak_days, 60) * 0.12
            if avg_hours_per_day >= 2.8 and streak_days >= 30
            else -10.0,
            "pl": (
                "Maratończyk Bez Pauzy",
                "Twoja bateria zasługuje na dodatek za pracę w szkodliwych warunkach.",
            ),
            "en": (
                "Nonstop Marathoner",
                "Your headphone battery deserves hazard pay this year.",
            ),
        },
        {
            "id": "sunrise_commuter",
            "score": (morning_share_pct - 20) * 1.8
            if morning_share_pct >= 22
            else -10.0,
            "pl": (
                "Poranny Rozruch",
                "Zanim zaparzysz pierwszą kawę, słuchawki już dawno robią robotę.",
            ),
            "en": (
                "Sunrise Commuter",
                "The headphones are already clocking overtime before your first coffee.",
            ),
        },
    ]
    winner = max(candidates, key=lambda c: c["score"])
    if winner["score"] <= 0:
        winner = candidates[0] if exploration_score >= 60 else candidates[3]

    return {
        "code": code,
        "archetype_id": winner["id"],
        "pl": {
            "title": winner["pl"][0],
            "tagline": winner["pl"][1],
        },
        "en": {
            "title": winner["en"][0],
            "tagline": winner["en"][1],
        },
        "axes": [
            {
                "id": "exploration",
                "left_pl": "Znane klasyki",
                "right_pl": "Odkrywca",
                "left_en": "Familiarity",
                "right_en": "Exploration",
                "score": exploration_score,
            },
            {
                "id": "freshness",
                "left_pl": "Archiwum",
                "right_pl": "Nowości 2024-26",
                "left_en": "Timeless",
                "right_en": "Fresh Drops",
                "score": freshness_score,
            },
            {
                "id": "loyalty",
                "left_pl": "Szybkie zmiany",
                "right_pl": "Bez przewijania",
                "left_en": "Restless",
                "right_en": "Deep Loyalty",
                "score": loyalty_score,
            },
            {
                "id": "chronotype",
                "left_pl": "Dzienny rytm",
                "right_pl": "Po zmroku",
                "left_en": "Daylight",
                "right_en": "After Hours",
                "score": nocturnal_score,
            },
        ],
    }


def main():
    with open("data/raw_events_clean.json", encoding="utf-8") as f:
        events = json.load(f)
    with open("data/metadata_cache_v2.json", encoding="utf-8") as f:
        cache = json.load(f)

    it_map = cache.get("itunes_tracks", {})
    dz_map = cache.get("dz_tracks", {})
    dz_albums = cache.get("dz_albums", {})
    dz_artists = cache.get("dz_artists", {})
    mb_map = cache.get("mb_artists", {})
    yt_durs = cache.get("yt_durations", {})

    def get_track_meta(title: str, artist: str, video_id: str | None = None) -> dict:
        tkey = f"{artist} ||| {title}"
        it = it_map.get(tkey, {}) or {}
        dz = dz_map.get(tkey, {}) or {}
        alb_id = dz.get("album_id")
        alb_meta = dz_albums.get(str(alb_id), {}) if alb_id else {}
        yt_dur = yt_durs.get(video_id) if video_id else None
        dur = it.get("duration_sec") or dz.get("duration_sec") or yt_dur
        year = it.get("year") or dz.get("year") or alb_meta.get("year")
        if year and not (1950 <= year <= 2026):
            year = None
        api_tags: list[str] = []
        if it.get("genre"):
            api_tags.append(it["genre"].lower())
        for g in alb_meta.get("genres", []):
            if g not in api_tags:
                api_tags.append(g)
        for tg in mb_map.get(artist, []):
            if tg not in api_tags:
                api_tags.append(tg)
        return {
            "duration_sec": dur,
            "year": year,
            "api_tags": api_tags,
            "explicit": bool(dz.get("explicit")),
        }

    known_durs = [
        v["duration_sec"]
        for m in (it_map, dz_map)
        for v in m.values()
        if isinstance(v, dict) and v.get("duration_sec") and 40 <= v["duration_sec"] <= 900
    ]
    fallback_dur = max(190, int(median(known_durs))) if known_durs else 190

    artist_api_tags: dict[str, list[str]] = defaultdict(list)
    for tkey, it in it_map.items():
        if " ||| " in tkey and isinstance(it, dict) and it.get("genre"):
            a = tkey.split(" ||| ", 1)[0]
            g = it["genre"].lower()
            if g not in artist_api_tags[a]:
                artist_api_tags[a].append(g)
    for tkey, dz in dz_map.items():
        if " ||| " in tkey and isinstance(dz, dict) and dz.get("album_id"):
            a = tkey.split(" ||| ", 1)[0]
            for g in dz_albums.get(str(dz["album_id"]), {}).get("genres", []):
                if g not in artist_api_tags[a]:
                    artist_api_tags[a].append(g)
    for a, tags in mb_map.items():
        for tg in tags:
            if tg not in artist_api_tags[a]:
                artist_api_tags[a].append(tg)

    artist_macro_cache: dict[str, list[str]] = {}
    artist_granular_cache: dict[str, list[str]] = {}

    def get_artist_macro(artist: str) -> list[str]:
        if not artist:
            return []
        if artist not in artist_macro_cache:
            artist_macro_cache[artist] = resolve_artist_microgenres(artist, artist_api_tags.get(artist, []))
        return artist_macro_cache[artist]

    def get_artist_granular(artist: str) -> list[str]:
        if not artist:
            return []
        if artist not in artist_granular_cache:
            artist_granular_cache[artist] = get_granular_tags(artist, artist_api_tags.get(artist, []))
        return artist_granular_cache[artist]

    yearly_summary = {}
    prior_artist_counts: Counter = Counter()
    artist_years_active: dict[str, set[int]] = defaultdict(set)
    artist_alltime_plays: Counter = Counter()

    for ev in events:
        gap = ev.get("gap_to_next_sec")
        y = ev["year"]
        a = ev["artist"]
        meta = get_track_meta(ev["title"], a, ev.get("video_id"))
        known_dur = meta["duration_sec"]
        near_end = bool(gap is not None and known_dur and (gap >= known_dur * 0.85 or (known_dur - gap) <= 10))
        is_skip = gap is not None and gap < 10 and not near_end
        if not is_skip and a:
            artist_years_active[a].add(y)
            artist_alltime_plays[a] += 1
            if y < 2026:
                prior_artist_counts[a] += 1

        ys = yearly_summary.setdefault(y, {"raw_starts": 0, "valid_plays": 0, "skips": 0, "seconds": 0.0, "artists": set()})
        ys["raw_starts"] += 1
        if is_skip:
            ys["skips"] += 1
        else:
            ys["valid_plays"] += 1
            if a:
                ys["artists"].add(a)
            dur = known_dur or fallback_dur
            if ev.get("source") == "yt_music" and dur > 600:
                l_sec = min(dur, gap) if gap is not None else min(dur, 1800)
            else:
                l_sec = dur
            ys["seconds"] += l_sec

    # Self-calibrated track duration (median of 60..420s gaps across all YTM events when >= 2 normal gaps)
    track_normal_gaps: dict[tuple[str, str], list[float]] = defaultdict(list)
    for ev in events:
        if ev.get("source", "ytm") == "ytm" and ev.get("artist") and ev.get("title"):
            g = ev.get("gap_to_next_sec")
            if g is not None and 60 <= g <= 420:
                track_normal_gaps[(ev["artist"], ev["title"])].append(g)
    inferred_dur: dict[tuple[str, str], int] = {
        k: round(median(v)) for k, v in track_normal_gaps.items() if len(v) >= 2
    }

    ev_2026 = [e for e in events if e["year"] == 2026]
    valid_2026 = []
    raw_starts_by_artist: Counter = Counter()
    skips_by_artist: Counter = Counter()
    fast_skips_count = 0
    total_skips_count = 0
    brutal_skips_5s_tracks: Counter = Counter()
    brutal_skips_5s_count = 0
    all_detected_loops: list[dict] = []

    for ev in ev_2026:
        a = ev["artist"]
        t = ev["title"]
        gap = ev.get("gap_to_next_sec")
        meta = get_track_meta(t, a, ev.get("video_id"))
        known_dur = meta["duration_sec"]
        dur = known_dur or fallback_dur
        near_end = bool(gap is not None and known_dur and (gap >= known_dur * 0.85 or (known_dur - gap) <= 10))
        if ev.get("source") == "yt_music" and dur > 600:
            listened_sec = min(dur, gap) if gap is not None else min(dur, 1800)
        else:
            listened_sec = dur

        if a:
            raw_starts_by_artist[a] += 1

        if gap is not None and gap <= 5 and not near_end:
            brutal_skips_5s_count += 1
            if a and t:
                brutal_skips_5s_tracks[(t, a)] += 1

        if gap is not None and gap < 10 and not near_end:
            fast_skips_count += 1
            total_skips_count += 1
            if a:
                skips_by_artist[a] += 1
            continue
        if gap is not None and gap < 30 and not near_end:
            total_skips_count += 1
            if a:
                skips_by_artist[a] += 1

        if ev.get("source", "ytm") == "ytm" and a and t and gap is not None:
            loop_d = meta["duration_sec"] or inferred_dur.get((a, t))
            if loop_d and loop_d >= 60:
                k_near = round(gap / loop_d)
                if 2 <= k_near <= 6 and gap <= 1200 and abs(gap - k_near * loop_d) <= max(12, 0.10 * loop_d):
                    ts_str = ev["timestamp"]
                    all_detected_loops.append({
                        "artist": a,
                        "title": t,
                        "estimated_plays": int(k_near),
                        "duration_sec": int(loop_d),
                        "gap_sec": int(round(gap)),
                        "date": ts_str[:10],
                        "time": ts_str[11:16],
                    })

        valid_2026.append({
            **ev,
            "dt": datetime.fromisoformat(ev["timestamp"]),
            "dur": dur,
            "listened_sec": listened_sec,
            "year_release": meta["year"],
            "macrogenres": get_artist_macro(a),
            "granular_tags": get_artist_granular(a),
        })

    total_valid = len(valid_2026)
    total_seconds = sum(e["listened_sec"] for e in valid_2026)
    exact_dur_plays = sum(1 for e in valid_2026 if get_track_meta(e["title"], e["artist"], e.get("video_id"))["duration_sec"])

    artists_cnt = Counter(e["artist"] for e in valid_2026 if e["artist"])
    artists_sec: Counter = Counter()
    tracks_cnt = Counter((e["title"], e["artist"]) for e in valid_2026 if e["artist"] and e["title"])
    tracks_sec: Counter = Counter()
    track_days = defaultdict(set)
    by_hour = Counter()
    by_wday = Counter()
    by_day = defaultdict(list)
    day_seconds = Counter()
    day_artist_counts: Counter = Counter()
    by_month = defaultdict(list)
    artist_days = defaultdict(set)

    macro_plays = Counter()
    granular_plays = Counter()
    primary_granular_plays = Counter()
    granular_tracks = defaultdict(set)
    granular_artists = defaultdict(Counter)

    city_plays = Counter()
    city_artists = defaultdict(Counter)
    city_tags = defaultdict(Counter)

    years_all = []
    night_plays = []
    morning_plays = []
    afternoon_plays = []
    am_plays = []
    nocturnal_count = 0

    for e in valid_2026:
        dt = e["dt"]
        a = e["artist"]
        t = e["title"]
        day_str = dt.strftime("%Y-%m-%d")
        mon_str = dt.strftime("%Y-%m")

        by_hour[f"{dt.hour:02d}"] += 1
        by_wday[dt.weekday()] += 1
        by_day[day_str].append(e)
        day_seconds[day_str] += e["listened_sec"]
        by_month[mon_str].append(e)

        if a:
            artists_sec[a] += e["listened_sec"]
            artist_days[a].add(day_str)
            day_artist_counts[(day_str, a)] += 1
            city = get_artist_city(a)
            if city:
                city_plays[city] += 1
                city_artists[city][a] += 1
                for g in e["granular_tags"][:2]:
                    city_tags[city][g] += 1
        if a and t:
            tracks_sec[(t, a)] += e["listened_sec"]
            track_days[(t, a)].add(day_str)

        if e["year_release"]:
            years_all.append(e["year_release"])

        for mg in e["macrogenres"]:
            macro_plays[mg] += 1

        if e["granular_tags"]:
            primary_granular_plays[e["granular_tags"][0]] += 1
        for gt in e["granular_tags"]:
            granular_plays[gt] += 1
            if a and t:
                granular_tracks[gt].add((t, a))
            if a:
                granular_artists[gt][a] += 1

        if dt.hour >= 19 or dt.hour < 5:
            nocturnal_count += 1
        if 2 <= dt.hour < 5:
            am_plays.append(e)
        if dt.hour >= 23 or dt.hour < 5:
            night_plays.append(e)
        elif 6 <= dt.hour < 12:
            morning_plays.append(e)
        elif 12 <= dt.hour < 19:
            afternoon_plays.append(e)

    # Emotional Whiplash Receipts (back-to-back sharp mood jumps within 1..8 minutes)
    whiplash_candidates = []
    for i in range(len(valid_2026) - 1):
        e1, e2 = valid_2026[i], valid_2026[i + 1]
        if not e1["artist"] or not e2["artist"] or not e1["macrogenres"] or not e2["macrogenres"]:
            continue
        gap_s = (e2["dt"] - e1["dt"]).total_seconds()
        if not (60 <= gap_s <= 480):
            continue
        m1, m2 = e1["macrogenres"][0], e2["macrogenres"][0]
        is_whiplash = (m1 in AGGRESSIVE_SCENES and m2 in SOFT_SCENES) or (m1 in SOFT_SCENES and m2 in AGGRESSIVE_SCENES)
        if is_whiplash:
            # Prefer recognizable artists
            score = artists_cnt[e1["artist"]] + artists_cnt[e2["artist"]]
            # Bonus if not generic preview title
            if "preview" in e1["title"].lower() or "preview" in e2["title"].lower():
                score -= 250
            whiplash_candidates.append((score, gap_s, e1, e2))

    whiplash_candidates.sort(key=lambda x: -x[0])
    whiplash_receipts = []
    seen_whiplash_pairs = set()
    for _, gap_s, e1, e2 in whiplash_candidates:
        pair_key = (e1["artist"], e2["artist"])
        if pair_key in seen_whiplash_pairs:
            continue
        seen_whiplash_pairs.add(pair_key)
        whiplash_receipts.append({
            "date": e1["dt"].strftime("%Y-%m-%d"),
            "time": e1["dt"].strftime("%H:%M"),
            "gap_min": max(1, round(gap_s / 60)),
            "from_artist": e1["artist"],
            "from_title": e1["title"],
            "to_artist": e2["artist"],
            "to_title": e2["title"],
        })
        if len(whiplash_receipts) >= 2:
            break

    # 2-5 AM Confessions
    am_days = Counter(e["dt"].strftime("%Y-%m-%d") for e in am_plays)
    am_tracks_cnt = Counter((e["title"], e["artist"]) for e in am_plays if e["artist"] and e["title"])
    am_peak_day, am_peak_cnt = am_days.most_common(1)[0] if am_days else ("", 0)
    am_confessions = {
        "total_plays": len(am_plays),
        "peak_night_date": am_peak_day,
        "peak_night_plays": am_peak_cnt,
        "top_tracks": [{"title": t, "artist": a, "plays": c} for (t, a), c in am_tracks_cnt.most_common(3)],
    }

    # Streaks
    dates = sorted(datetime.strptime(d, "%Y-%m-%d").date() for d in by_day)
    max_streak = cur = 1 if dates else 0
    streak_start = streak_end = dates[0] if dates else None
    cur_start = dates[0] if dates else None
    for i in range(1, len(dates)):
        if (dates[i] - dates[i - 1]).days == 1:
            cur += 1
        else:
            cur = 1
            cur_start = dates[i]
        if cur > max_streak:
            max_streak = cur
            streak_start = cur_start
            streak_end = dates[i]

    peak_day, peak_items = max(by_day.items(), key=lambda kv: len(kv[1]))
    peak_day_artists = Counter(e["artist"] for e in peak_items if e["artist"]).most_common(3)

    best_day_track = max(
        ((d, t, a, c) for d, items in by_day.items() for (t, a), c in Counter((x["title"], x["artist"]) for x in items if x["artist"]).items()),
        key=lambda x: x[3],
    )

    # Artist Single-Day Binge Marathons (e.g., 62x Kaz Bałagane on June 29!)
    artist_binge_marathons = []
    seen_binge_artists = set()
    for (d_str, a), cnt in day_artist_counts.most_common(25):
        if a in seen_binge_artists:
            continue
        seen_binge_artists.add(a)
        artist_binge_marathons.append({
            "date": d_str,
            "artist": a,
            "plays": cnt,
            "image": artist_image_path(a),
        })
        if len(artist_binge_marathons) >= 4:
            break

    max_loop, cur_loop, best_loop_track, best_loop_date, prev = 0, 0, ("", ""), "", None
    for e in valid_2026:
        ta = (e["title"], e["artist"])
        if not e["artist"]:
            cur_loop = 0
            prev = None
            continue
        cur_loop = cur_loop + 1 if ta == prev else 1
        prev = ta
        if cur_loop > max_loop:
            max_loop = cur_loop
            best_loop_track = ta
            best_loop_date = e["dt"].strftime("%Y-%m-%d")

    # Best track per artist (preferring track with local audio preview!)
    artist_all_tracks: dict[str, list[tuple[str, int]]] = defaultdict(list)
    for (t, a), c in tracks_cnt.most_common():
        artist_all_tracks[a].append((t, c))

    def get_artist_audio_and_top_track(artist: str) -> tuple[str | None, str | None]:
        tlist = artist_all_tracks.get(artist, [])
        top_title = tlist[0][0] if tlist else None
        for t, _ in tlist[:6]:
            aud = track_audio_path(artist, t)
            if aud:
                return top_title, aud
        return top_title, None

    def format_artist(artist: str, rank: int | None = None) -> dict:
        mgs = get_artist_macro(artist)
        primary_mg = mgs[0] if mgs else None
        mg_def = MICROGENRE_DEFS.get(primary_mg, {}) if primary_mg else {}
        gtags = get_artist_granular(artist)
        raw_s = raw_starts_by_artist[artist]
        skp = skips_by_artist[artist]
        dz_fan = (dz_artists.get(artist) or {}).get("nb_fan")
        pct_badge = compute_fan_percentile(artists_cnt[artist], dz_fan)
        bt_title, bt_audio = get_artist_audio_and_top_track(artist)
        return {
            **({"rank": rank} if rank is not None else {}),
            "name": artist,
            "plays": artists_cnt[artist],
            "minutes": round(artists_sec[artist] / 60),
            "hours": round(artists_sec[artist] / 3600, 1),
            "active_days": len(artist_days[artist]),
            "skip_rate_pct": round(100 * skp / max(1, raw_s), 1),
            "microgenres": gtags,
            "primary_genre_pl": mg_def.get("pl", gtags[0] if gtags else "Alternatywa"),
            "primary_genre_en": mg_def.get("en", gtags[0] if gtags else "Alternative"),
            "image": artist_image_path(artist),
            "alltime_plays": artist_alltime_plays[artist],
            "years_active": sorted(artist_years_active[artist]),
            "fan_percentile": pct_badge,
            "top_track_title": bt_title,
            "audio_url": bt_audio,
        }

    def format_track(title: str, artist: str, plays: int, rank: int | None = None) -> dict:
        meta = get_track_meta(title, artist)
        mgs = get_artist_macro(artist)
        primary_mg = mgs[0] if mgs else None
        mg_def = MICROGENRE_DEFS.get(primary_mg, {}) if primary_mg else {}
        return {
            **({"rank": rank} if rank is not None else {}),
            "title": title,
            "artist": artist,
            "plays": plays,
            "distinct_days": len(track_days.get((title, artist), set())),
            "minutes": round(tracks_sec[(title, artist)] / 60),
            "year": meta["year"],
            "cover": track_cover_path(artist, title) or artist_image_path(artist),
            "preview_url": track_audio_path(artist, title),
            "primary_genre_pl": mg_def.get("pl", "Eklektyczny"),
            "primary_genre_en": mg_def.get("en", "Eclectic"),
        }

    top_artists_out = [format_artist(a, idx) for idx, (a, _) in enumerate(artists_cnt.most_common(50), 1)]
    top_tracks_out = [format_track(t, a, c, idx) for idx, ((t, a), c) in enumerate(tracks_cnt.most_common(50), 1)]

    # Granular microgenres: multi-artist scenes first (so Slide 03 Top 5 stays rich),
    # followed by remaining single-artist clean primary microgenres (>= 5 plays).
    significant_granular = sorted(
        [
            (gt, p)
            for gt, p in granular_plays.most_common()
            if p >= 10 and len(granular_artists[gt]) >= 2
        ],
        key=lambda item: (1 if len(granular_artists[item[0]]) >= 3 else 0, item[1]),
        reverse=True,
    )
    seen_mg = {gt for gt, _ in significant_granular}
    extra_primary = sorted(
        [(gt, p) for gt, p in primary_granular_plays.items() if p >= 5 and gt not in seen_mg],
        key=lambda item: -item[1],
    )
    all_microgenre_items = significant_granular + extra_primary
    tagged_valid_plays = sum(1 for e in valid_2026 if e["granular_tags"])
    microgenres_out = []
    for gt, plays in all_microgenre_items:
        top_arts = [{"name": a, "image": artist_image_path(a)} for a, _ in granular_artists[gt].most_common(4)]
        microgenres_out.append({
            "id": slugify(gt),
            "label_pl": tag_display_pl(gt),
            "label_en": gt,
            "desc_pl": ", ".join(x["name"] for x in top_arts[:3]),
            "desc_en": ", ".join(x["name"] for x in top_arts[:3]),
            "family": "granular" if len(granular_artists[gt]) >= 2 else "primary",
            "plays": plays,
            "artist_count": len(granular_artists[gt]),
            "share_pct": round(100 * plays / max(1, total_valid), 1),
            "tracks": len(granular_tracks[gt]),
            "top_artists": top_arts,
        })
    total_microgenres_count = len(microgenres_out)

    headline_scenes = []
    for mg_id, plays in macro_plays.most_common(8):
        mg_def = MICROGENRE_DEFS[mg_id]
        headline_scenes.append({
            "id": mg_id,
            "label_pl": mg_def["pl"],
            "label_en": mg_def["en"],
            "plays": plays,
            "share_pct": round(100 * plays / max(1, total_valid), 1),
        })

    total_city_plays = max(1, sum(city_plays.values()))
    sound_cities = []
    for cid, cplays in city_plays.most_common(4):
        cdef = CITY_DEFS[cid]
        top_ca = [format_artist(a) for a, _ in city_artists[cid].most_common(3)]
        sound_cities.append({
            "id": cid,
            "name_pl": cdef["pl"],
            "name_en": cdef["en"],
            "sub_pl": cdef["sub_pl"],
            "sub_en": cdef["sub_en"],
            "plays": cplays,
            "share_pct": round(100 * cplays / total_city_plays, 1),
            "top_artists": top_ca,
            "top_tags": [t for t, _ in city_tags[cid].most_common(3)],
        })

    def build_tod_slot(slot_plays: list[dict], key: str) -> dict:
        cnt = len(slot_plays)
        a_cnt = Counter(e["artist"] for e in slot_plays if e["artist"])
        t_cnt = Counter((e["title"], e["artist"]) for e in slot_plays if e["artist"] and e["title"])
        m_cnt = Counter(gt for e in slot_plays for gt in e["granular_tags"][:1])
        top_a = a_cnt.most_common(1)[0][0] if a_cnt else ""
        top_t, top_ta = t_cnt.most_common(1)[0][0] if t_cnt else ("", "")
        top_gt = m_cnt.most_common(1)[0][0] if m_cnt else ""
        return {
            "slot": key,
            "plays": cnt,
            "share_pct": round(100 * cnt / max(1, total_valid), 1),
            "top_artist": format_artist(top_a) if top_a else None,
            "top_track": format_track(top_t, top_ta, t_cnt[(top_t, top_ta)]) if top_t else None,
            "top_genre_pl": tag_display_pl(top_gt),
            "top_genre_en": top_gt,
            "top_artists_list": [[a, c] for a, c in a_cnt.most_common(5)],
        }

    days_pl_full = ["Poniedziałek", "Wtorek", "Środa", "Czwartek", "Piątek", "Sobota", "Niedziela"]
    days_en_full = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    peak_hour_idx = max(range(24), key=lambda h: by_hour[f"{h:02d}"])
    busiest_wday_idx = max(range(7), key=lambda i: by_wday[i])
    night_leaders_cnt = Counter(e["artist"] for e in night_plays if e["artist"])
    chronobiology = {
        "by_hour": {f"{h:02d}": by_hour[f"{h:02d}"] for h in range(24)},
        "by_weekday": [{"day_pl": DAYS_PL[i], "day_en": DAYS_EN[i], "plays": by_wday[i]} for i in range(7)],
        "peak_hour": peak_hour_idx,
        "peak_hour_plays": by_hour[f"{peak_hour_idx:02d}"],
        "busiest_weekday": {
            "day_pl": days_pl_full[busiest_wday_idx],
            "day_en": days_en_full[busiest_wday_idx],
            "plays": by_wday[busiest_wday_idx],
        },
        "night_leaders": [[a, c] for a, c in night_leaders_cnt.most_common(3)],
        "city_mapped_pct": round(100 * sum(city_plays.values()) / max(1, total_valid), 1),
        "morning": build_tod_slot(morning_plays, "morning"),
        "afternoon": build_tod_slot(afternoon_plays, "afternoon"),
        "late_night": build_tod_slot(night_plays, "late_night"),
    }

    era_specs = [
        ("era_1", ["2026-01", "2026-02", "2026-03", "2026-04"], "Sty - Kwi", "Jan - Apr", 0),
        ("era_2", ["2026-05", "2026-06", "2026-07", "2026-08"], "Maj - Sie", "May - Aug", 1),
        ("era_3", ["2026-09", "2026-10", "2026-11", "2026-12"], "Wrz - Gru", "Sep - Dec", 2),
    ]
    eras_out = []
    used_breakouts: set[str] = set()
    used_era_tracks: set[tuple[str, str]] = set()
    used_era_tags: set[str] = set()
    for eid, months_list, range_pl, range_en, s_idx in era_specs:
        ep = [e for m in months_list for e in by_month[m]]
        if not ep:
            continue
        ea_cnt = Counter(e["artist"] for e in ep if e["artist"])
        et_cnt = Counter((e["title"], e["artist"]) for e in ep if e["artist"] and e["title"])
        emg_cnt = Counter(mg for e in ep for mg in e["macrogenres"][:1])
        egt_cnt = Counter(gt for e in ep for gt in e["granular_tags"][:2])
        top_mgs = [mg for mg, _ in emg_cnt.most_common(2)]

        chosen_tags = [gt for gt, _ in egt_cnt.most_common(12) if gt not in used_era_tags][:2]
        if len(chosen_tags) < 2:
            for gt, _ in egt_cnt.most_common(6):
                if gt not in chosen_tags:
                    chosen_tags.append(gt)
                if len(chosen_tags) == 2:
                    break
        used_era_tags.update(chosen_tags)
        names = build_era_name(chosen_tags, s_idx)

        top_a, top_a_season_plays = ea_cnt.most_common(1)[0] if ea_cnt else ("", 0)

        # True seasonal breakout artist: highest concentration (%) of that artist's year inside this season (>= 35 plays)
        breakout_candidates = sorted(
            [
                (a, c, round(100 * c / max(1, artists_cnt[a])))
                for a, c in ea_cnt.items()
                if c >= 35 and a not in used_breakouts
            ],
            key=lambda x: (-x[2], -x[1]),
        )
        if not breakout_candidates:
            breakout_candidates = [
                (a, c, round(100 * c / max(1, artists_cnt[a])))
                for a, c in ea_cnt.most_common(5)
                if a not in used_breakouts
            ]
        b_name, b_plays, b_pct = breakout_candidates[0] if breakout_candidates else (top_a, top_a_season_plays, 100)
        if b_name:
            used_breakouts.add(b_name)

        top_t, top_ta = next(((t, a) for (t, a), _ in et_cnt.most_common(15) if (t, a) not in used_era_tracks), ("", ""))
        if not top_t and et_cnt:
            top_t, top_ta = et_cnt.most_common(1)[0][0]
        if top_t:
            used_era_tracks.add((top_t, top_ta))

        eras_out.append({
            "id": eid,
            "months_pl": range_pl,
            "months_en": range_en,
            "title_pl": names["pl"],
            "title_en": names["en"],
            "sub_pl": names["sub_pl"],
            "sub_en": names["sub_en"],
            "plays": len(ep),
            "minutes": round(sum(e["listened_sec"] for e in ep) / 60),
            "top_genres_pl": [MICROGENRE_DEFS[m]["pl"] for m in top_mgs if m in MICROGENRE_DEFS],
            "top_genres_en": [MICROGENRE_DEFS[m]["en"] for m in top_mgs if m in MICROGENRE_DEFS],
            "top_artist": format_artist(top_a) if top_a else None,
            "top_artist_season_plays": top_a_season_plays,
            "breakout_artist": format_artist(b_name) if b_name else None,
            "breakout_season_plays": b_plays,
            "breakout_year_share_pct": b_pct,
            "top_track": format_track(top_t, top_ta, et_cnt[(top_t, top_ta)]) if top_t else None,
        })

    monthly_out = []
    for m_key in sorted(by_month):
        ep = by_month[m_key]
        ea_cnt = Counter(e["artist"] for e in ep if e["artist"])
        et_cnt = Counter((e["title"], e["artist"]) for e in ep if e["artist"] and e["title"])
        emg_cnt = Counter(gt for e in ep for gt in e["granular_tags"][:1])
        top_gt = emg_cnt.most_common(1)[0][0] if emg_cnt else ""
        top_a = ea_cnt.most_common(1)[0][0] if ea_cnt else ""
        top_t, top_ta = et_cnt.most_common(1)[0][0] if et_cnt else ("", "")
        monthly_out.append({
            "month": m_key,
            "plays": len(ep),
            "minutes": round(sum(e["listened_sec"] for e in ep) / 60),
            "unique_artists": len(ea_cnt),
            "top_artist": top_a,
            "top_track": f"{top_t} - {top_ta}" if top_t else "",
            "top_genre_pl": tag_display_pl(top_gt),
            "top_genre_en": top_gt,
        })

    qualified_artists = [a for a, rs in raw_starts_by_artist.items() if rs >= 25]
    most_skipped_artists = sorted(
        [
            {
                "name": a,
                "raw_starts": raw_starts_by_artist[a],
                "skips": skips_by_artist[a],
                "skip_rate_pct": round(100 * skips_by_artist[a] / raw_starts_by_artist[a], 1),
                "image": artist_image_path(a),
            }
            for a in qualified_artists
            if skips_by_artist[a] > 0
        ],
        key=lambda x: (-x["skip_rate_pct"], -x["skips"]),
    )[:5]

    no_skip_artists = sorted(
        [
            {
                "name": a,
                "raw_starts": raw_starts_by_artist[a],
                "valid_plays": artists_cnt[a],
                "skips": skips_by_artist[a],
                "completion_pct": round(100 * (1 - skips_by_artist[a] / raw_starts_by_artist[a]), 1),
                "image": artist_image_path(a),
            }
            for a in qualified_artists
        ],
        key=lambda x: (-x["completion_pct"], -x["valid_plays"]),
    )[:5]

    most_consistent = sorted(artist_days.items(), key=lambda kv: (len(kv[1]), artists_cnt[kv[0]]), reverse=True)[:8]

    breakthrough_artists = [
        {**format_artist(a), "prior_plays": prior_artist_counts[a]}
        for a, _ in artists_cnt.most_common(120)
        if prior_artist_counts[a] <= 2
    ][:6]

    veteran_artists = sorted(
        [
            {**format_artist(a), "years_count": len(artist_years_active[a]), "prior_plays": prior_artist_counts[a]}
            for a, _ in artists_cnt.most_common(80)
            if len(artist_years_active[a]) >= 4 and prior_artist_counts[a] >= 30
        ],
        key=lambda x: (-x["years_count"], -x["alltime_plays"]),
    )[:6]

    multi_year = []
    for yr in sorted(yearly_summary):
        ys = yearly_summary[yr]
        if ys["valid_plays"] < 50 and ys["seconds"] < 18000:
            continue
        multi_year.append({
            "year": yr,
            "valid_plays": ys["valid_plays"],
            "skips": ys["skips"],
            "hours": round(ys["seconds"] / 3600, 1),
            "unique_artists": len(ys["artists"]),
        })
    multi_year = multi_year[-5:]

    y2025_hours = next((x["hours"] for x in multi_year if x["year"] == 2025), 0)
    y2026_hours = round(total_seconds / 3600, 1)
    yoy_growth_pct = round(100 * (y2026_hours - y2025_hours) / y2025_hours, 1) if y2025_hours else 0.0

    listened_minutes = round(total_seconds / 60)
    listened_hours = round(total_seconds / 3600, 1)
    global_volume_percentile = "Top 1%" if listened_minutes >= 40_000 else ("Top 3%" if listened_minutes >= 25_000 else "Top 10%")

    # Competitive & Creative Layer
    one_play_count = sum(1 for c in artists_cnt.values() if c == 1)
    ghosting_pct = round(100 * one_play_count / max(1, len(artists_cnt)))
    top10_share_pct = round(100 * sum(c for _, c in artists_cnt.most_common(10)) / max(1, total_valid), 1)
    avg_hours_per_day = round(listened_hours / max(1, len(by_day)), 1)
    fresh_2025_2026_pct = round(100 * sum(1 for y in years_all if y >= 2025) / max(1, len(years_all)), 1)
    late_night_share_pct = round(100 * len(night_plays) / max(1, total_valid), 1)
    morning_share_pct = round(100 * len(morning_plays) / max(1, total_valid), 1)

    fresh_plays = sum(1 for y in years_all if y >= 2024)
    freshness_pct = (100 * fresh_plays / max(1, len(years_all))) if years_all else 75.0
    nocturnal_pct = 100 * nocturnal_count / max(1, total_valid)
    skip_rate_pct = round(100 * total_skips_count / max(1, len(ev_2026)), 1)

    med_year = int(median(years_all)) if years_all else 2025
    mean_year = round(sum(years_all) / len(years_all), 1) if years_all else 2025.0
    listening_age = max(18, min(68, round(20 + max(0.0, (2026 - mean_year) * 1.5))))

    personality = compute_listening_personality(
        len(artists_cnt),
        total_valid,
        freshness_pct,
        fresh_2025_2026_pct,
        max_streak,
        skip_rate_pct,
        nocturnal_pct,
        late_night_share_pct,
        morning_share_pct,
        ghosting_pct,
        top10_share_pct,
        avg_hours_per_day,
        med_year,
    )

    chaos_score = min(96, max(45, round(len(microgenres_out) * 0.25 + (len(city_plays) * 6.0))))
    aux_score = min(98, max(55, round((100 - skip_rate_pct) * 0.78 + min(20, len(sound_cities) * 4.8))))
    underground_score = min(96, max(40, round(ghosting_pct * 0.8 + (100 - sum(c for _, c in artists_cnt.most_common(10)) * 100 / max(1, total_valid)) * 0.3)))

    throwbacks = [t for t in top_tracks_out if t.get("year") and t["year"] <= 2012]
    oldest_throwback = throwbacks[0] if throwbacks else None

    if listened_minutes >= 40_000:
        league_pl, league_en = "Czołówka światowa (Top 1%)", "AUDIO CHALLENGER (Top 1%)"
    elif listened_minutes >= 25_000:
        league_pl, league_en = "Liga diamentowa (Top 3%)", "DIAMOND LEAGUE (Top 3%)"
    else:
        league_pl, league_en = "Liga złota (Top 10%)", "GOLD LEAGUE (Top 10%)"

    competitive = {
        "league_pl": league_pl,
        "league_en": league_en,
        "listening_age": listening_age,
        "mean_release_year": round(mean_year),
        "listening_age_basis_pl": f"Śr. rok wydania Twoich hitów: {round(mean_year)} · {round(fresh_2025_2026_pct)}% premier 2025-26",
        "listening_age_basis_en": f"Avg release year: {round(mean_year)} · {round(fresh_2025_2026_pct)}% 2025-26 drops",
        "chaos_score": chaos_score,
        "aux_score": aux_score,
        "underground_score": underground_score,
        "ghosting_pct": ghosting_pct,
        "oldest_throwback": oldest_throwback,
    }

    time_equivalents = {
        "flights_waw_lon": round(listened_hours / 2.6),
        "lotr_marathons": round(listened_hours / 11.4),
        "work_months": round(listened_hours / 160, 1),
    }

    top1_a = top_artists_out[0]
    top_ns = no_skip_artists[0] if no_skip_artists else {"name": top1_a["name"], "valid_plays": top1_a["plays"], "raw_starts": top1_a["plays"]}
    top_ms = most_skipped_artists[0] if most_skipped_artists else None
    one_play_str = f"{one_play_count:,}".replace(",", "\u00a0")
    completion_val = round(100 - skip_rate_pct, 1)
    completion_pl = str(int(completion_val)) if completion_val.is_integer() else str(completion_val).replace(".", ",")
    if top_ms:
        ms_val = round(top_ms["skip_rate_pct"])
        red_pl = (
            f"Przewinąłeś {top_ms['name']} w {ms_val}% podejść "
            f"({top_ms['skips']}/{top_ms['raw_starts']}). A {one_play_str} artystów? Jedna randka i cisza w eterze."
        )
        red_en = (
            f"You skipped {top_ms['name']} {ms_val}% of the time "
            f"({top_ms['skips']}/{top_ms['raw_starts']}). And {one_play_count:,} artists? One play, zero callbacks."
        )
    else:
        red_pl = f"{one_play_str} artystów dostało u Ciebie jedną szansę ({ghosting_pct}% wszystkich) - zero sentymentów."
        red_en = f"Played {one_play_count:,} artists once ({ghosting_pct}% of all artists) - zero second dates."

    flags = {
        "red_flag_pl": red_pl,
        "red_flag_en": red_en,
        "green_flag_pl": (
            f"{completion_pl}% numerów gra u Ciebie ponad 30\u00a0s bez nerwowego „dalej”. "
            f"Przy {top_ns['name']} nie pękłeś ani razu ({top_ns['valid_plays']}/{top_ns['raw_starts']})."
        ),
        "green_flag_en": (
            f"{completion_val}% of tracks survive past 30 seconds. "
            f"For {top_ns['name']}, you hit skip exactly zero times ({top_ns['valid_plays']}/{top_ns['raw_starts']})."
        ),
    }

    # Continuous listening sessions (consecutive events <= 900s apart)
    longest_sessions = []
    if valid_2026:
        sessions_raw = []
        cur_sess = [valid_2026[0]]
        for ev in valid_2026[1:]:
            if (ev["dt"] - cur_sess[-1]["dt"]).total_seconds() <= 900:
                cur_sess.append(ev)
            else:
                sessions_raw.append(cur_sess)
                cur_sess = [ev]
        sessions_raw.append(cur_sess)
        sessions_raw.sort(key=lambda s: -len(s))
        for s in sessions_raw[:3]:
            dt0, dt1 = s[0]["dt"], s[-1]["dt"]
            hrs = round((dt1 - dt0).total_seconds() / 3600, 1)
            top_s_arts = Counter(x["artist"] for x in s if x["artist"]).most_common(3)
            longest_sessions.append({
                "date": dt0.strftime("%Y-%m-%d"),
                "end_date": dt1.strftime("%Y-%m-%d"),
                "start_time": dt0.strftime("%H:%M"),
                "end_time": dt1.strftime("%H:%M"),
                "hours": hrs,
                "tracks": len(s),
                "top_artists": [[a, c] for a, c in top_s_arts],
            })

    # Interactive Quiz for Slide 06 (#2, #1, #3 shuffled order so #1 isn't always first)
    quiz_top_artist = []
    if len(top_artists_out) >= 3:
        for a_rec, is_win in ((top_artists_out[1], False), (top_artists_out[0], True), (top_artists_out[2], False)):
            quiz_top_artist.append({
                "name": a_rec["name"],
                "image": a_rec["image"],
                "plays": a_rec["plays"],
                "is_winner": is_win,
            })

    # Distinct per-slide local .mp3 audio mapping
    used_audio_urls: set[str] = set()

    def pick_local_audio(*candidates: tuple[str, str] | None, allow_reuse: bool = False) -> dict | None:
        for cand in candidates:
            if not cand or not cand[0] or not cand[1]:
                continue
            url = track_audio_path(cand[1], cand[0])
            if url and (allow_reuse or url not in used_audio_urls):
                used_audio_urls.add(url)
                return {
                    "title": cand[0],
                    "artist": cand[1],
                    "preview_url": url,
                    "cover": track_cover_path(cand[1], cand[0]) or artist_image_path(cand[1]),
                }
        for tr in top_tracks_out:
            url = tr.get("preview_url")
            if url and (allow_reuse or url not in used_audio_urls):
                used_audio_urls.add(url)
                return {
                    "title": tr["title"],
                    "artist": tr["artist"],
                    "preview_url": url,
                    "cover": tr["cover"],
                }
        return None

    def top_tr(idx: int) -> tuple[str, str] | None:
        return (top_tracks_out[idx]["title"], top_tracks_out[idx]["artist"]) if len(top_tracks_out) > idx else None

    def artist_tr(name: str) -> tuple[str, str] | None:
        tlist = artist_all_tracks.get(name, [])
        for t, _ in tlist[:6]:
            if track_audio_path(name, t):
                return (t, name)
        return (tlist[0][0], name) if tlist else None

    top_art_names = [a["name"] for a in top_artists_out]
    era_artists = [e["top_artist"]["name"] for e in eras_out if e.get("top_artist")]
    era_breakouts = [e["breakout_artist"]["name"] for e in eras_out if e.get("breakout_artist")]
    marathon_artists = [m["artist"] for m in artist_binge_marathons]
    night_art_names = [a for a, _ in night_leaders_cnt.most_common(4)]
    breakthrough_names = [a["name"] for a in breakthrough_artists]
    ns_icon_name = no_skip_artists[0]["name"] if no_skip_artists else (top_art_names[4] if len(top_art_names) > 4 else None)

    def artist_at(names: list[str], idx: int) -> tuple[str, str] | None:
        return artist_tr(names[idx]) if len(names) > idx else None

    slide_audio = {
        "intro": pick_local_audio(top_tr(0), allow_reuse=True),
        "minutes": pick_local_audio(artist_at(top_art_names, 2), top_tr(2), top_tr(1)),
        "microgenres": pick_local_audio(artist_at(top_art_names, 6), artist_at(top_art_names, 7), top_tr(5)),
        "cities": pick_local_audio(artist_at(night_art_names, 1), artist_at(top_art_names, 3), top_tr(6)),
        "eras": pick_local_audio(artist_at(era_breakouts, 2), artist_at(era_artists, 1), top_tr(4)),
        "top_artist": pick_local_audio(top_tr(2), artist_at(top_art_names, 0), top_tr(0)),
        "top_artists": pick_local_audio(artist_at(top_art_names, 1), top_tr(6)),
        "top_tracks": pick_local_audio(top_tr(0), allow_reuse=True),
        "obsessions": pick_local_audio(artist_at(marathon_artists, 0), top_tr(7)),
        "personality": pick_local_audio(artist_tr(ns_icon_name) if ns_icon_name else None, artist_at(top_art_names, 4), top_tr(8)),
        "discoveries": pick_local_audio(artist_at(breakthrough_names, 0), artist_at(breakthrough_names, 1), top_tr(7)),
        "summary": pick_local_audio(top_tr(0), allow_reuse=True),
    }

    ytm_valid_plays = sum(1 for e in valid_2026 if e.get("source", "ytm") == "ytm")
    yt_music_valid_plays = sum(1 for e in valid_2026 if e.get("source") == "yt_music")
    ytm_minutes = round(sum(e["listened_sec"] for e in valid_2026 if e.get("source", "ytm") == "ytm") / 60)
    yt_music_minutes = round(sum(e["listened_sec"] for e in valid_2026 if e.get("source") == "yt_music") / 60)

    detected_loops_sorted = sorted(all_detected_loops, key=lambda x: (-x["estimated_plays"], -x["gap_sec"]))
    detected_loops_top: list[dict] = []
    seen_loop_tracks: set[tuple[str, str]] = set()
    for lp in detected_loops_sorted:
        key = (lp["artist"], lp["title"])
        if key in seen_loop_tracks:
            continue
        seen_loop_tracks.add(key)
        detected_loops_top.append(lp)
        if len(detected_loops_top) >= 10:
            break
    detected_loop_extra_plays = sum(x["estimated_plays"] - 1 for x in all_detected_loops)

    dataset = {
        "meta": {
            "source": "YouTube + YouTube Music",
            "year": 2026,
            "generated_at": datetime.now().isoformat(timespec="seconds"),
            "date_range": [valid_2026[0]["timestamp"], valid_2026[-1]["timestamp"]] if valid_2026 else [],
        },
        "overview": {
            "raw_starts": len(ev_2026),
            "valid_plays": total_valid,
            "ytm_plays": ytm_valid_plays,
            "yt_music_plays": yt_music_valid_plays,
            "ytm_minutes": ytm_minutes,
            "yt_music_minutes": yt_music_minutes,
            "skips_under_30s": total_skips_count,
            "fast_skips_under_10s": fast_skips_count,
            "brutal_skips_5s": brutal_skips_5s_count,
            "skip_rate_pct": skip_rate_pct,
            "listened_minutes": listened_minutes,
            "listened_hours": listened_hours,
            "nonstop_days": round(total_seconds / 86400, 1),
            "global_percentile": global_volume_percentile,
            "exact_duration_coverage_pct": round(100 * exact_dur_plays / max(1, total_valid), 1),
            "unique_tracks": len(tracks_cnt),
            "unique_artists": len(artists_cnt),
            "tagged_plays_pct": round(100 * tagged_valid_plays / max(1, total_valid), 1),
            "total_microgenres": total_microgenres_count,
            "multi_artist_scenes_count": len(significant_granular),
            "active_days": len(by_day),
            "longest_streak_days": max_streak,
            "streak_range": [streak_start.isoformat(), streak_end.isoformat()] if streak_start and streak_end else [],
            "top10_artists_share_pct": round(100 * sum(c for _, c in artists_cnt.most_common(10)) / max(1, total_valid), 1),
            "one_play_artists": one_play_count,
            "median_release_year": med_year,
            "yoy_hours_growth_pct": yoy_growth_pct,
            "avg_hours_per_active_day": round(listened_hours / max(1, len(by_day)), 1),
            "active_days_pct_ytd": round(100 * len(by_day) / max(1, (dates[-1] - datetime(2026, 1, 1).date()).days + 1)) if dates else 0,
            "fresh_2025_2026_pct": round(100 * sum(1 for y in years_all if y >= 2025) / max(1, len(years_all)), 1),
            "dated_tracks_count": len(years_all),
            "completion_rate_pct": completion_val,
        },
        "competitive": competitive,
        "time_equivalents": time_equivalents,
        "whiplash_receipts": whiplash_receipts,
        "am_confessions": am_confessions,
        "flags": flags,
        "quiz_top_artist": quiz_top_artist,
        "listening_personality": personality,
        "sound_cities": sound_cities,
        "headline_scenes": headline_scenes,
        "multi_year": multi_year,
        "microgenres": microgenres_out,
        "chronobiology": chronobiology,
        "eras": eras_out,
        "top_artists": top_artists_out,
        "top_tracks": top_tracks_out,
        "obsessions": {
            "longest_loop": {
                "title": best_loop_track[0],
                "artist": best_loop_track[1],
                "consecutive_plays": max_loop,
                "date": best_loop_date,
                "cover": track_cover_path(best_loop_track[1], best_loop_track[0]) or artist_image_path(best_loop_track[1]),
            },
            "biggest_day_binge": {
                "date": best_day_track[0],
                "title": best_day_track[1],
                "artist": best_day_track[2],
                "plays": best_day_track[3],
                "cover": track_cover_path(best_day_track[2], best_day_track[1]) or artist_image_path(best_day_track[2]),
            },
            "artist_marathons": artist_binge_marathons,
            "peak_day": {
                "date": peak_day,
                "plays": len(peak_items),
                "minutes": round(day_seconds[peak_day] / 60),
                "hours": round(day_seconds[peak_day] / 3600, 1),
                "top_artists": [[a, c] for a, c in peak_day_artists],
            },
            "longest_sessions": longest_sessions,
            "detected_loops": detected_loops_top,
            "detected_loop_sessions": len(all_detected_loops),
            "detected_loop_extra_plays": detected_loop_extra_plays,
            "most_consistent": [format_artist(a) for a, _ in most_consistent],
        },
        "skip_insights": {
            "most_skipped": most_skipped_artists,
            "no_skip_icons": no_skip_artists,
            "brutal_victims": [{"title": t, "artist": a, "skips": c} for (t, a), c in brutal_skips_5s_tracks.most_common(3)],
        },
        "breakthrough_artists": breakthrough_artists,
        "veteran_artists": veteran_artists,
        "monthly": monthly_out,
        "slide_audio": slide_audio,
    }

    os.makedirs("public/data", exist_ok=True)
    for out_file in ("public/data/wrapped-2026.json", "data/wrapped-2026.json"):
        with open(out_file, "w", encoding="utf-8") as f:
            json.dump(dataset, f, ensure_ascii=False, separators=(",", ":"))

    print("=== WRAPPED 2026 v3 DATASET REPORT ===")
    print(f"Minutes: {listened_minutes} (ytm={ytm_minutes}, yt_music={yt_music_minutes}) | Primary microgenres: {total_microgenres_count} | Multi-artist scenes: {len(microgenres_out)}")
    print(f"Detected loops: {len(all_detected_loops)} sessions (+{detected_loop_extra_plays} extra plays), top 5:", detected_loops_top[:5])
    print("Competitive:", competitive)
    print("Time equivalents:", time_equivalents)
    print("Whiplash receipts:", whiplash_receipts)
    print("AM confessions:", am_confessions)
    print("Artist marathons:", [(x['date'], x['artist'], x['plays']) for x in artist_binge_marathons])
    print("Top track distinct days:", top_tracks_out[0]['title'], top_tracks_out[0]['distinct_days'])
    print("Obsessions audio:", slide_audio["obsessions"])


if __name__ == "__main__":
    main()
