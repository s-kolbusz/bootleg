import json
import os
import re
import time
import unicodedata
from collections import Counter, defaultdict

import requests

from normalize import clean_track_title, normalize_artist_name, slugify

ITUNES_HEADERS = {"User-Agent": "YTMWrapped/2.0 (personal-wrapped)"}
MB_HEADERS = {"User-Agent": "YTMWrapped/2.0 (personal-wrapped; contact@example.com)"}

JUNK_MB_TAGS = {
    "polish", "polska", "pl", "uk", "usa", "british", "american", "german",
    "french", "scottish", "scotland", "schottland", "english", "englisch",
    "spanish", "latvian", "rodrigo fomins", "new york", "london", "united kingdom",
    "european", "seen live", "favorites", "favourite", "all", "music", "bookmark",
    "to clean up", "lidarr", "2008 universal fire victim", "pescetarian", "vegan",
    "eurovision 2024 artists", "fuzzy artist - radio show", "side project", "producer",
    "rapper", "dj", "voice actor", "composer", "film composer", "french composer",
    "relic inn", "millennial",
}

TAG_CANONICAL = {
    "hip-hop": "hip hop",
    "hiphop": "hip hop",
    "polish hip-hop": "polish hip hop",
    "polish rap": "polish hip hop",
    "trip-hop": "trip hop",
    "singer/songwriter": "singer-songwriter",
    "rock and roll": "rock & roll",
    "electro house": "electro house",
}


def strip_accents(s: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFKD", s)
        if not unicodedata.combining(c)
    )


def norm_key(s: str) -> str:
    s = strip_accents((s or "").lower())
    return re.sub(r"[^a-z0-9]+", "", s)


def artist_matches(expected: str, candidate: str) -> bool:
    if not expected or not candidate:
        return False
    a = norm_key(expected)
    b = norm_key(candidate)
    if not a or not b:
        return False
    if a == b:
        return True
    if len(a) >= 4 and (a in b or b in a):
        return True
    # Token overlap for multi-word artists
    ta = set(re.findall(r"[a-z0-9]{2,}", strip_accents(expected.lower())))
    tb = set(re.findall(r"[a-z0-9]{2,}", strip_accents(candidate.lower())))
    if ta and tb and (ta & tb):
        overlap = len(ta & tb) / min(len(ta), len(tb))
        return overlap >= 0.6
    return False


def clean_search_title(title: str) -> str:
    t = re.sub(r"\s*[\(\[].*?[\)\]]", "", title or "").strip()
    t = re.sub(r"\s+(?:feat\.|ft\.)\s+.*$", "", t, flags=re.I).strip()
    return t or title


def clean_mb_tag(tag: str, artist: str = "") -> str | None:
    t = re.sub(r"\s+", " ", (tag or "").strip().lower())
    t = TAG_CANONICAL.get(t, t)
    if len(t) < 2 or len(t) > 38:
        return None
    if t.startswith("#") or t in JUNK_MB_TAGS or re.fullmatch(r"(19|20)\d{2}s?", t):
        return None
    if artist and norm_key(t) == norm_key(artist):
        return None
    return t


def search_itunes_track(session: requests.Session, title: str, artist: str) -> tuple[dict, bool]:
    """Returns (data, rate_limited). Uses single fast request so script never stalls."""
    ctitle = clean_search_title(title)
    query = f"{artist} {ctitle}".strip() if artist else ctitle
    try:
        r = session.get(
            "https://itunes.apple.com/search",
            params={"term": query, "entity": "song", "country": "PL", "limit": 5},
            headers=ITUNES_HEADERS,
            timeout=6,
        )
        if r.status_code in (403, 429):
            return {}, True
        if r.status_code != 200:
            return {}, False
        results = r.json().get("results", [])
        if not results:
            return {}, False

        best = None
        t_norm = norm_key(ctitle)
        for hit in results:
            h_artist = hit.get("artistName", "")
            h_title = hit.get("trackName", "")
            if artist:
                if artist_matches(artist, h_artist) and (
                    t_norm in norm_key(h_title) or norm_key(h_title) in t_norm or not t_norm
                ):
                    best = hit
                    break
            else:
                if t_norm and t_norm == norm_key(clean_search_title(h_title)):
                    best = hit
                    break

        if best is None and artist:
            for hit in results:
                if artist_matches(artist, hit.get("artistName", "")):
                    best = hit
                    break

        if not best:
            return {}, False

        rel = best.get("releaseDate", "")
        year = int(rel[:4]) if rel and rel[:4].isdigit() else None
        ms = best.get("trackTimeMillis") or 0
        art = best.get("artworkUrl100") or ""
        art_hd = re.sub(r"\d+x\d+bb\.(jpg|png)$", "1000x1000bb.jpg", art) if art else None
        return {
            "matched_artist": best.get("artistName", ""),
            "matched_title": best.get("trackName", ""),
            "album": best.get("collectionName", ""),
            "duration_sec": round(ms / 1000) if ms else None,
            "year": year,
            "genre": best.get("primaryGenreName", ""),
            "preview_url": best.get("previewUrl") or None,
            "artwork_url": art_hd,
        }, False
    except Exception:
        return {}, False


def deezer_get(session: requests.Session, url: str, params: dict | None = None) -> dict:
    for attempt in range(3):
        try:
            r = session.get(url, params=params, timeout=10)
            data = r.json()
            if isinstance(data, dict) and data.get("error", {}).get("code") == 4:
                time.sleep(2.2 * (attempt + 1))
                continue
            return data if isinstance(data, dict) else {}
        except Exception:
            time.sleep(0.8)
    return {}


def search_deezer_track(session: requests.Session, title: str, artist: str) -> dict:
    ctitle = clean_search_title(title)
    query = f"{artist} {ctitle}".strip() if artist else ctitle
    res = deezer_get(session, "https://api.deezer.com/search/track", {"q": query, "limit": 5})
    items = res.get("data", [])
    if not items:
        return {}

    hit = None
    for item in items:
        h_artist = (item.get("artist") or {}).get("name", "")
        if artist and artist_matches(artist, h_artist):
            hit = item
            break
    if hit is None and not artist:
        t_norm = norm_key(ctitle)
        for item in items:
            if norm_key(clean_search_title(item.get("title", ""))) == t_norm:
                hit = item
                break
    if not hit:
        return {}

    tid = hit.get("id")
    detail = deezer_get(session, f"https://api.deezer.com/track/{tid}") if tid else {}
    bpm = detail.get("bpm") or 0
    rel = detail.get("release_date", "")
    year = int(rel[:4]) if rel and rel[:4].isdigit() else None
    art_obj = detail.get("artist") or hit.get("artist") or {}
    alb_obj = detail.get("album") or hit.get("album") or {}
    return {
        "track_id": tid,
        "matched_artist": art_obj.get("name", ""),
        "artist_id": art_obj.get("id"),
        "artist_pic": art_obj.get("picture_xl") or art_obj.get("picture_big"),
        "album_id": alb_obj.get("id"),
        "album_title": alb_obj.get("title"),
        "cover_xl": alb_obj.get("cover_xl") or alb_obj.get("cover_big"),
        "duration_sec": detail.get("duration") or hit.get("duration") or None,
        "bpm": round(float(bpm), 1) if bpm and float(bpm) > 0 else None,
        "explicit": bool(detail.get("explicit_lyrics") or hit.get("explicit_lyrics")),
        "rank": detail.get("rank") or hit.get("rank"),
        "year": year,
    }


def search_deezer_artist(session: requests.Session, artist: str) -> dict:
    res = deezer_get(session, "https://api.deezer.com/search/artist", {"q": artist, "limit": 5})
    for item in res.get("data", []):
        if artist_matches(artist, item.get("name", "")):
            return {
                "artist_id": item.get("id"),
                "name": item.get("name"),
                "picture_xl": item.get("picture_xl") or item.get("picture_big"),
                "nb_fan": item.get("nb_fan", 0),
            }
    return {}


def fetch_deezer_album_genres(session: requests.Session, album_id: int) -> dict:
    data = deezer_get(session, f"https://api.deezer.com/album/{album_id}")
    if not data or not data.get("id"):
        return {}
    genres = [g.get("name", "").lower() for g in ((data.get("genres") or {}).get("data") or []) if g.get("name")]
    rel = data.get("release_date", "")
    year = int(rel[:4]) if rel and rel[:4].isdigit() else None
    return {"genres": genres, "year": year, "cover_xl": data.get("cover_xl")}


def fetch_mb_verified_tags(session: requests.Session, artist: str, sample_track: str) -> list[str]:
    """Verify artist via recording title to avoid homonym collisions (e.g. Igo/Vixen/Pat)."""
    if not artist or not sample_track:
        return []
    ctitle = clean_search_title(sample_track).replace('"', "")
    cartist = artist.replace('"', "")
    try:
        r = session.get(
            "https://musicbrainz.org/ws/2/recording",
            params={"query": f'recording:"{ctitle}" AND artist:"{cartist}"', "limit": 3, "fmt": "json"},
            headers=MB_HEADERS,
            timeout=10,
        )
        if r.status_code != 200:
            return []
        recs = r.json().get("recordings", [])
        if not recs:
            return []
        mb_artist_id = None
        for rec in recs:
            for ac in rec.get("artist-credit", []):
                aobj = ac.get("artist") or {}
                if artist_matches(artist, aobj.get("name", "")):
                    mb_artist_id = aobj.get("id")
                    break
            if mb_artist_id:
                break
        if not mb_artist_id:
            return []
        time.sleep(1.05)
        r2 = session.get(
            f"https://musicbrainz.org/ws/2/artist/{mb_artist_id}",
            params={"inc": "tags", "fmt": "json"},
            headers=MB_HEADERS,
            timeout=10,
        )
        if r2.status_code != 200:
            return []
        raw_tags = sorted(r2.json().get("tags", []), key=lambda x: x.get("count", 0), reverse=True)
        out = []
        for item in raw_tags:
            ct = clean_mb_tag(item.get("name", ""), artist)
            if ct and ct not in out:
                out.append(ct)
            if len(out) >= 8:
                break
        return out
    except Exception:
        return []


def download_image(session: requests.Session, url: str | None, dest_path: str) -> bool:
    if os.path.exists(dest_path) and os.path.getsize(dest_path) > 1200:
        return True
    if not url:
        return False
    try:
        r = session.get(url, timeout=12)
        if r.status_code == 200 and len(r.content) > 1200:
            ct = r.headers.get("Content-Type", "")
            if "image" in ct or url.endswith((".jpg", ".jpeg", ".png")):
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

    cache_path = "data/metadata_cache_v2.json"
    cache = {"itunes_tracks": {}, "dz_tracks": {}, "dz_albums": {}, "dz_artists": {}, "mb_artists": {}, "yt_resolved": {}}
    if os.path.exists(cache_path):
        with open(cache_path, encoding="utf-8") as f:
            loaded = json.load(f)
            cache.update(loaded)

    def save_cache():
        with open(cache_path, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False)

    # Filter 2026 valid plays for priority enrichment
    y2026 = [e for e in events if e["year"] == 2026]
    valid_2026 = [e for e in y2026 if e["gap_to_next_sec"] is None or e["gap_to_next_sec"] >= 30]

    session = requests.Session()

    # Step A: Try resolving top unresolved Release - Topic tracks by title + Deezer
    unresolved_counts = Counter(
        (e["title"], e.get("video_id"))
        for e in valid_2026
        if not e["artist"] and e["title"]
    )
    print(f"Unresolved Release-Topic unique tracks in 2026 valid plays: {len(unresolved_counts)}")
    for (title, vid), cnt in unresolved_counts.most_common(30):
        if cnt < 2:
            continue
        rkey = f"rel ||| {title}"
        if rkey not in cache["yt_resolved"]:
            dz = search_deezer_track(session, title, "")
            resolved_artist = normalize_artist_name(dz.get("matched_artist") or "")
            cache["yt_resolved"][rkey] = resolved_artist
            time.sleep(0.14)

    save_cache()

    # Apply resolved Release - Topic artists in memory and persist updated raw_events_clean.json
    updated_rel = 0
    for e in events:
        if not e["artist"] and e["title"]:
            resolved = cache["yt_resolved"].get(f"rel ||| {e['title']}", "")
            if resolved:
                e["artist"] = resolved
                e["resolution_source"] = "title_api_match"
                updated_rel += 1
    if updated_rel:
        with open("data/raw_events_clean.json", "w", encoding="utf-8") as f:
            json.dump(events, f, ensure_ascii=False, separators=(",", ":"))
        print(f"Resolved {updated_rel} Release-Topic play events to named artists.")

    # Recompute 2026 valid plays with resolved artists
    valid_2026 = [e for e in events if e["year"] == 2026 and (e["gap_to_next_sec"] is None or e["gap_to_next_sec"] >= 30)]

    artist_counts = Counter(e["artist"] for e in valid_2026 if e["artist"])
    track_counts = Counter((e["title"], e["artist"]) for e in valid_2026 if e["artist"] and e["title"])

    # Pick top 500 tracks + top track for each of the top 300 artists
    artist_top_track: dict[str, str] = {}
    artist_top_vid: dict[str, str] = {}
    track_top_vid: dict[tuple[str, str], str] = {}
    for (t, a), _ in track_counts.most_common():
        if a not in artist_top_track:
            artist_top_track[a] = t
    for e in valid_2026:
        a, t, vid = e["artist"], e["title"], e.get("video_id")
        if vid:
            if a and a not in artist_top_vid:
                artist_top_vid[a] = vid
            if (t, a) not in track_top_vid:
                track_top_vid[(t, a)] = vid

    target_tracks = [ta for ta, _ in track_counts.most_common(500)]
    for a, _ in artist_counts.most_common(300):
        t = artist_top_track.get(a)
        if t and (t, a) not in target_tracks:
            target_tracks.append((t, a))

    target_artists = [a for a, _ in artist_counts.most_common(300)]

    print(f"Enriching {len(target_tracks)} tracks (iTunes + Deezer) and {len(target_artists)} artists...")

    from taxonomy import ARTIST_MICROGENRES

    try:
        # 1. Deezer tracks for ALL target_tracks (fast, high coverage)
        dz_calls = 0
        for idx, (title, artist) in enumerate(target_tracks, 1):
            tkey = f"{artist} ||| {title}"
            if tkey not in cache["dz_tracks"]:
                cache["dz_tracks"][tkey] = search_deezer_track(session, title, artist)
                dz_calls += 1
                time.sleep(0.13)
                if dz_calls % 50 == 0:
                    save_cache()
                    print(f"  Deezer tracks progress: {idx}/{len(target_tracks)}")
        save_cache()

        # 2. iTunes Search for Top 45 tracks + monthly/night highlights (for permanent .m4a audio previews & 1000x1000 art)
        it_targets = target_tracks[:45]
        it_rate_limited = 0
        for idx, (title, artist) in enumerate(it_targets, 1):
            tkey = f"{artist} ||| {title}"
            existing = cache["itunes_tracks"].get(tkey)
            if existing and existing.get("preview_url"):
                continue
            if it_rate_limited >= 3:
                print(f"  iTunes rate-limit reached at {idx}/{len(it_targets)}, keeping existing previews.")
                break
            data, limited = search_itunes_track(session, title, artist)
            if limited:
                it_rate_limited += 1
                time.sleep(2.5)
                continue
            it_rate_limited = 0
            cache["itunes_tracks"][tkey] = data
            time.sleep(0.8)
            if idx % 15 == 0:
                save_cache()
                print(f"  iTunes previews progress: {idx}/{len(it_targets)}")
        save_cache()

        # 3. Deezer album genres for unique album_ids
        album_ids = {
            v["album_id"]
            for v in cache["dz_tracks"].values()
            if isinstance(v, dict) and v.get("album_id")
        }
        alb_list = sorted(album_ids)
        alb_calls = 0
        for idx, aid in enumerate(alb_list, 1):
            s_aid = str(aid)
            if s_aid not in cache["dz_albums"]:
                cache["dz_albums"][s_aid] = fetch_deezer_album_genres(session, aid)
                alb_calls += 1
                time.sleep(0.13)
                if alb_calls % 50 == 0:
                    save_cache()
                    print(f"  Deezer albums progress: {idx}/{len(alb_list)}")
        save_cache()

        # 4. Deezer artist portraits for Top 300 artists
        art_calls = 0
        for idx, artist in enumerate(target_artists, 1):
            if artist not in cache["dz_artists"]:
                cache["dz_artists"][artist] = search_deezer_artist(session, artist)
                art_calls += 1
                time.sleep(0.13)
                if art_calls % 50 == 0:
                    save_cache()
                    print(f"  Deezer artists progress: {idx}/{len(target_artists)}")
        save_cache()

        # 5. Verified MusicBrainz tags only for Top 120 artists NOT already mapped in taxonomy
        mb_targets = [a for a in target_artists[:120] if a not in ARTIST_MICROGENRES]
        print(f"  MusicBrainz targets (unmapped in curated taxonomy): {len(mb_targets)}")
        for idx, artist in enumerate(mb_targets, 1):
            if artist not in cache["mb_artists"]:
                sample = artist_top_track.get(artist, "")
                cache["mb_artists"][artist] = fetch_mb_verified_tags(session, artist, sample)
                time.sleep(1.05)
                if idx % 10 == 0:
                    save_cache()
                    print(f"  Verified MusicBrainz artists: {idx}/{len(mb_targets)}")
    finally:
        save_cache()

    # 5. Download local media for Top 50 artists and Top 50 tracks (plus era/record anchors)
    os.makedirs("public/media/artists", exist_ok=True)
    os.makedirs("public/media/covers", exist_ok=True)

    # Identify also night/morning/breakthrough/veteran candidates so all get local images
    night_cnt = Counter(e["artist"] for e in valid_2026 if e["artist"] and (int(e["timestamp"][11:13]) >= 23 or int(e["timestamp"][11:13]) < 5))
    morning_cnt = Counter(e["artist"] for e in valid_2026 if e["artist"] and 6 <= int(e["timestamp"][11:13]) < 12)
    prior_artists = {e["artist"] for e in events if e["year"] < 2026 and e["artist"]}
    breakthrough_top = [a for a, _ in artist_counts.most_common(120) if a not in prior_artists][:10]

    artists_to_download = list(dict.fromkeys(
        [a for a, _ in artist_counts.most_common(50)]
        + [a for a, _ in night_cnt.most_common(5)]
        + [a for a, _ in morning_cnt.most_common(5)]
        + breakthrough_top
    ))

    dl_art_ok = 0
    for artist in artists_to_download:
        slug = slugify(artist)
        dest = f"public/media/artists/{slug}.jpg"
        dz_art = cache["dz_artists"].get(artist, {})
        pic_url = dz_art.get("picture_xl")
        if not pic_url:
            # fallback to top track cover / artwork
            t = artist_top_track.get(artist, "")
            tkey = f"{artist} ||| {t}"
            pic_url = (cache["dz_tracks"].get(tkey, {}) or {}).get("artist_pic") or (cache["itunes_tracks"].get(tkey, {}) or {}).get("artwork_url")
        if not pic_url and artist in artist_top_vid:
            pic_url = f"https://i.ytimg.com/vi/{artist_top_vid[artist]}/hqdefault.jpg"
        if download_image(session, pic_url, dest):
            dl_art_ok += 1

    # Download covers for Top 60 tracks + monthly #1 tracks
    by_month_tracks: dict[str, Counter] = defaultdict(Counter)
    for e in valid_2026:
        if e["artist"] and e["title"]:
            by_month_tracks[e["timestamp"][:7]][(e["title"], e["artist"])] += 1
    monthly_top_tracks = [cnt.most_common(1)[0][0] for cnt in by_month_tracks.values() if cnt]

    tracks_to_download = list(dict.fromkeys([ta for ta, _ in track_counts.most_common(60)] + monthly_top_tracks))
    dl_cov_ok = 0
    for title, artist in tracks_to_download:
        slug = slugify(f"{artist}-{title}")
        dest = f"public/media/covers/{slug}.jpg"
        tkey = f"{artist} ||| {title}"
        cov_url = (cache["itunes_tracks"].get(tkey, {}) or {}).get("artwork_url") or (cache["dz_tracks"].get(tkey, {}) or {}).get("cover_xl")
        if not cov_url and (title, artist) in track_top_vid:
            cov_url = f"https://i.ytimg.com/vi/{track_top_vid[(title, artist)]}/hqdefault.jpg"
        if download_image(session, cov_url, dest):
            dl_cov_ok += 1

    it_matched = sum(1 for v in cache["itunes_tracks"].values() if v.get("duration_sec"))
    it_previews = sum(1 for v in cache["itunes_tracks"].values() if v.get("preview_url"))
    dz_matched = sum(1 for v in cache["dz_tracks"].values() if v.get("duration_sec"))
    print(f"Enrichment complete! iTunes matched: {it_matched} (previews: {it_previews}), Deezer matched: {dz_matched}")
    print(f"Local media downloaded: {dl_art_ok}/{len(artists_to_download)} artist portraits, {dl_cov_ok}/{len(tracks_to_download)} track covers")


if __name__ == "__main__":
    main()
