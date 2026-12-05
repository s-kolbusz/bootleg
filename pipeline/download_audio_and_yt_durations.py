import json
import os
import re
import time
from collections import Counter, defaultdict

import requests

from enrich_metadata import artist_matches, clean_search_title, fetch_mb_verified_tags
from normalize import normalize_artist_name, slugify

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
}


def fetch_yt_duration_sec(session: requests.Session, video_id: str) -> int | None:
    if not video_id:
        return None
    try:
        r = session.get(f"https://www.youtube.com/watch?v={video_id}", headers=HEADERS, timeout=10)
        if r.status_code != 200:
            return None
        m = re.search(r'"lengthSeconds":"(\d+)"', r.text)
        if m:
            sec = int(m.group(1))
            if 10 <= sec <= 18000:
                return sec
    except Exception:
        pass
    return None


def fetch_fresh_deezer_preview(session: requests.Session, track_id: int | None, title: str, artist: str) -> str | None:
    try:
        if track_id:
            r = session.get(f"https://api.deezer.com/track/{track_id}", timeout=8)
            if r.status_code == 200:
                prev = r.json().get("preview")
                if prev:
                    return prev
        ctitle = clean_search_title(title)
        r = session.get("https://api.deezer.com/search/track", params={"q": f"{artist} {ctitle}", "limit": 5}, timeout=8)
        if r.status_code == 200:
            for item in r.json().get("data", []):
                if artist_matches(artist, (item.get("artist") or {}).get("name", "")) and item.get("preview"):
                    return item["preview"]
    except Exception:
        pass
    return None


def download_audio_file(session: requests.Session, url: str | None, dest_path: str) -> bool:
    if os.path.exists(dest_path) and os.path.getsize(dest_path) > 20000:
        return True
    if not url:
        return False
    try:
        r = session.get(url, timeout=12)
        if r.status_code == 200 and len(r.content) > 20000:
            os.makedirs(os.path.dirname(dest_path), exist_ok=True)
            with open(dest_path, "wb") as f:
                f.write(r.content)
            return True
    except Exception:
        pass
    return False


def main():
    with open("data/raw_events_clean.json", encoding="utf-8") as f:
        events = json.load(f)
    with open("data/metadata_cache_v2.json", encoding="utf-8") as f:
        cache = json.load(f)

    cache.setdefault("yt_durations", {})
    yt_resolved = cache.get("yt_resolved", {})
    for e in events:
        if not e["artist"] and e["title"]:
            res = yt_resolved.get(f"rel ||| {e['title']}", "")
            if res:
                e["artist"] = res
                e["resolution_source"] = "title_api_match"

    with open("data/raw_events_clean.json", "w", encoding="utf-8") as f:
        json.dump(events, f, ensure_ascii=False, separators=(",", ":"))

    valid_26 = [e for e in events if e["year"] == 2026 and (e["gap_to_next_sec"] is None or e["gap_to_next_sec"] >= 30)]
    dz_tracks = cache.get("dz_tracks", {})
    it_tracks = cache.get("itunes_tracks", {})
    mb_artists = cache.setdefault("mb_artists", {})

    session = requests.Session()

    # 1. Fetch exact YouTube durations for top unmapped tracks/DJ sets in 2026
    unmapped_vids = Counter()
    for e in valid_26:
        vid = e.get("video_id")
        if not vid:
            continue
        k = f"{e['artist']} ||| {e['title']}"
        has_dur = (dz_tracks.get(k) or {}).get("duration_sec") or (it_tracks.get(k) or {}).get("duration_sec")
        if not has_dur:
            unmapped_vids[vid] += 1

    yt_targets = [vid for vid, cnt in unmapped_vids.most_common(120) if cnt >= 2 and vid not in cache["yt_durations"]]
    print(f"Fetching YT exact durations for {len(yt_targets)} unmapped multi-play tracks/sets...")
    for idx, vid in enumerate(yt_targets, 1):
        dur = fetch_yt_duration_sec(session, vid)
        cache["yt_durations"][vid] = dur
        time.sleep(0.18)
        if idx % 30 == 0:
            with open("data/metadata_cache_v2.json", "w", encoding="utf-8") as f:
                json.dump(cache, f, ensure_ascii=False)
            print(f"  YT durations: {idx}/{len(yt_targets)}")

    # 2. Expand MusicBrainz tags for top 140 artists not yet cached in mb_artists (fast polite 1 req/s)
    artist_cnt = Counter(e["artist"] for e in valid_26 if e["artist"])
    artist_top_track = {}
    for e in valid_26:
        a = e["artist"]
        if a and a not in artist_top_track:
            artist_top_track[a] = e["title"]
    # Better: pick most played track per artist
    track_cnt = Counter((e["title"], e["artist"]) for e in valid_26 if e["artist"] and e["title"])
    artist_best_track = {}
    for (t, a), _ in track_cnt.most_common():
        if a not in artist_best_track:
            artist_best_track[a] = t

    mb_missing = [a for a, _ in artist_cnt.most_common(130) if a not in mb_artists][:55]
    print(f"Expanding MusicBrainz tags for {len(mb_missing)} additional artists...")
    for idx, artist in enumerate(mb_missing, 1):
        mb_artists[artist] = fetch_mb_verified_tags(session, artist, artist_best_track.get(artist, ""))
        time.sleep(1.02)
        if idx % 15 == 0:
            with open("data/metadata_cache_v2.json", "w", encoding="utf-8") as f:
                json.dump(cache, f, ensure_ascii=False)
            print(f"  MB expansion: {idx}/{len(mb_missing)}")

    # 3. Download local 30s MP3/M4A previews for Top 20 tracks + Top 12 artists' #1 tracks + Night/Morning/Era/Breakthrough highlights
    by_month = defaultdict(Counter)
    night_tracks = Counter()
    morning_tracks = Counter()
    for e in valid_26:
        if not e["artist"] or not e["title"]:
            continue
        ta = (e["title"], e["artist"])
        by_month[e["timestamp"][:7]][ta] += 1
        h = int(e["timestamp"][11:13])
        if h >= 23 or h < 5:
            night_tracks[ta] += 1
        elif 6 <= h < 12:
            morning_tracks[ta] += 1

    era2_tracks = Counter()
    for m in ("2026-05", "2026-06", "2026-07", "2026-08"):
        era2_tracks.update(by_month[m])

    # Build priority audio target list
    audio_targets = []
    audio_targets.extend([ta for ta, _ in track_cnt.most_common(25)])
    for a, _ in artist_cnt.most_common(15):
        t = artist_best_track.get(a)
        if t:
            audio_targets.append((t, a))
    audio_targets.extend([ta for ta, _ in night_tracks.most_common(5)])
    audio_targets.extend([ta for ta, _ in morning_tracks.most_common(5)])
    audio_targets.extend([ta for ta, _ in era2_tracks.most_common(5)])
    # Also add KITSCHKRIEG, LATIN MAFIA, majtis top tracks
    for special_a in ("KITSCHKRIEG", "LATIN MAFIA", "majtis", "Tax Free", "730 Huncho", "Schrotthagen", "Fred again..", "Kizo", "Pezet", "Taco Hemingway"):
        if special_a in artist_best_track:
            audio_targets.append((artist_best_track[special_a], special_a))

    audio_targets = list(dict.fromkeys(audio_targets))
    os.makedirs("public/media/audio", exist_ok=True)
    ok_audio = 0
    for title, artist in audio_targets:
        slug = slugify(f"{artist}-{title}")
        dest = f"public/media/audio/{slug}.mp3"
        if os.path.exists(dest) and os.path.getsize(dest) > 20000:
            ok_audio += 1
            continue
        k = f"{artist} ||| {title}"
        dz = dz_tracks.get(k) or {}
        preview_url = fetch_fresh_deezer_preview(session, dz.get("track_id"), title, artist)
        if not preview_url:
            preview_url = (it_tracks.get(k) or {}).get("preview_url")
        if download_audio_file(session, preview_url, dest):
            ok_audio += 1
        time.sleep(0.14)

    with open("data/metadata_cache_v2.json", "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False)

    print(f"Done! Local audio previews ready: {ok_audio}/{len(audio_targets)} files in public/media/audio/")


if __name__ == "__main__":
    main()
