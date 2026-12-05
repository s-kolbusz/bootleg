import csv
import html
import io
import json
import os
import re
import zipfile
from collections import Counter
from datetime import datetime

from normalize import (
    clean_track_title,
    clean_whitespace,
    is_generic_release_channel,
    is_uploader_channel,
    normalize_artist_name,
    split_artist_title_from_raw,
)

MONTHS = {
    "sty": 1, "lut": 2, "mar": 3, "kwi": 4, "maj": 5, "cze": 6,
    "lip": 7, "sie": 8, "wrz": 9, "paź": 10, "paz": 10, "lis": 11, "gru": 12,
    "jan": 1, "feb": 2, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}

DATE_RE = re.compile(
    r"(\d{1,2})\s+([a-ząćęłńóśźż]+)\.?\s+(\d{4}),\s+(\d{2}):(\d{2}):(\d{2})",
    re.I,
)
LINK_RE = re.compile(r'<a\s+href="([^"]+)"[^>]*>(.*?)</a>', re.S | re.I)
VIDEO_ID_RE = re.compile(r"[?&]v=([A-Za-z0-9_-]{6,20})")
CHANNEL_ID_RE = re.compile(r"/channel/(UC[A-Za-z0-9_-]+)")
PRODUCT_RE = re.compile(r'mdl-typography--title">\s*([^<]+?)\s*(?:<br>|</span>|</p>)', re.I)
BODY_RE = re.compile(r'mdl-typography--body-1">\s*(.*?)\s*</div>', re.S | re.I)

MUSIC_TITLE_RE = re.compile(
    r"\b(official\s+(?:music\s+)?video|official\s+audio|lyric\s+video|visualizer|boiler\s+room|h[oö]r\s+berlin|cercle|dj\s+set|full\s+set|remix|prod\.|feat\.|ft\.)\b",
    re.I,
)
NON_MUSIC_RE = re.compile(
    r"\b(podcast|wywiad|interview|recenzja|review|reacts?|reaction|tutorial|kurs|vlog|gameplay|#shorts|trailer|zwiastun|dokument|documentary|wykład|lecture|news|wiadomości|unboxing|test\s+sprzętu)\b",
    re.I,
)


def parse_pl_datetime(date_str: str) -> datetime | None:
    m = DATE_RE.search(date_str)
    if not m:
        return None
    d, mon, y, H, M, S = m.groups()
    mon_num = MONTHS.get(mon.lower()[:3])
    if not mon_num:
        return None
    try:
        return datetime(int(y), mon_num, int(d), int(H), int(M), int(S))
    except ValueError:
        return None


def load_library_lookup(z: zipfile.ZipFile) -> dict[str, dict]:
    lookup: dict[str, dict] = {}
    for name in z.namelist():
        if name.endswith("music library songs.csv"):
            text = z.read(name).decode("utf-8", errors="replace")
            reader = csv.DictReader(io.StringIO(text))
            for row in reader:
                vid = (row.get("Identyfikator filmu") or row.get("Video ID") or "").strip()
                if not vid:
                    continue
                artists = []
                for i in range(1, 23):
                    a = clean_whitespace(row.get(f"Artist Name {i}") or "")
                    if a:
                        artists.append(normalize_artist_name(a))
                title = clean_track_title(row.get("Song Title") or "")
                album = clean_whitespace(row.get("Album Title") or "")
                if artists or title:
                    lookup[vid] = {
                        "title": title,
                        "album": album,
                        "primary_artist": artists[0] if artists else "",
                        "all_artists": artists,
                    }
    return lookup


def load_playlists_lookup(z: zipfile.ZipFile) -> dict[str, list[str]]:
    vid_playlists: dict[str, list[str]] = {}
    for name in z.namelist():
        if "/playlisty/" in name and name.endswith("-filmy.csv"):
            pl_name = os.path.basename(name).replace("-filmy.csv", "").strip()
            text = z.read(name).decode("utf-8", errors="replace")
            reader = csv.reader(io.StringIO(text))
            header = next(reader, None)
            if not header:
                continue
            for row in reader:
                if row and row[0].strip():
                    vid = row[0].strip()
                    vid_playlists.setdefault(vid, []).append(pl_name)
    return vid_playlists


def main():
    zip_path = "takeout-20261204T092923Z-1-001.zip"
    os.makedirs("data", exist_ok=True)

    with zipfile.ZipFile(zip_path) as z:
        library = load_library_lookup(z)
        playlists_map = load_playlists_lookup(z)

        hist_files = [
            n for n in z.namelist()
            if "historia/" in n and n.endswith(".html") and "wyszukiwania" not in n
        ]
        if not hist_files:
            raise FileNotFoundError("Could not find watch-history HTML in Takeout zip")

        raw_html = z.read(hist_files[0]).decode("utf-8", errors="ignore")

    print(f"Loaded library lookup: {len(library)} tracks | Playlists mapped: {len(playlists_map)} videoIds")

    all_events = []
    blocks = raw_html.split('<div class="outer-cell')
    for idx, block in enumerate(blocks[1:], start=1):
        pm = PRODUCT_RE.search(block)
        product = clean_whitespace(html.unescape(pm.group(1))) if pm else "Unknown"
        bm = BODY_RE.search(block)
        if not bm:
            continue
        body = bm.group(1)
        parts = [clean_whitespace(html.unescape(re.sub(r"<[^>]+>", "", p))) for p in body.split("<br>")]
        parts = [p for p in parts if p]
        if not parts:
            continue
        dt = parse_pl_datetime(parts[-1])
        if not dt:
            continue

        links = LINK_RE.findall(body)
        video_id = None
        channel_id = None
        raw_url = ""
        raw_title = ""
        raw_channel = ""

        if links:
            vurl, vtext = links[0]
            raw_url = vurl
            vm = VIDEO_ID_RE.search(vurl)
            if vm:
                video_id = vm.group(1)
            raw_title = html.unescape(vtext)
        else:
            raw_title = re.sub(r"^Obejrzano:\s*", "", parts[0], flags=re.I)

        if len(links) > 1:
            curl, ctext = links[1]
            cm = CHANNEL_ID_RE.search(curl)
            if cm:
                channel_id = cm.group(1)
            raw_channel = html.unescape(ctext)

        all_events.append({
            "idx": idx,
            "dt": dt,
            "product": product,
            "video_id": video_id,
            "channel_id": channel_id,
            "raw_url": raw_url,
            "raw_title": clean_whitespace(raw_title),
            "raw_channel": clean_whitespace(raw_channel),
        })

    # Sort chronologically ascending; preserve original order tie-breaker descending idx (newer first in Takeout)
    all_events.sort(key=lambda x: (x["dt"], -x["idx"]))

    # Pass 1: Build known music artist & video index from YouTube Music + library
    ytm_artists: set[str] = set()
    ytm_vids: set[str] = set()
    for ev in all_events:
        if ev["product"] != "YouTube Music":
            continue
        if ev["video_id"]:
            ytm_vids.add(ev["video_id"])
        norm_c = normalize_artist_name(ev["raw_channel"]).lower()
        if norm_c and len(norm_c) >= 3 and not is_generic_release_channel(ev["raw_channel"]) and not is_uploader_channel(ev["raw_channel"]):
            ytm_artists.add(norm_c)
        if ev["video_id"] in library and library[ev["video_id"]]["primary_artist"]:
            pa = library[ev["video_id"]]["primary_artist"].lower()
            if len(pa) >= 3:
                ytm_artists.add(pa)

    # Pass 2: Classify every event as ytm, verified yt_music, or skip
    music_indices: list[int] = []
    yt_match_reasons: Counter = Counter()
    for i, ev in enumerate(all_events):
        if ev["product"] == "YouTube Music":
            ev["source"] = "ytm"
            music_indices.append(i)
            continue
        if ev["product"] != "YouTube":
            continue
        if "/shorts/" in ev["raw_url"]:
            continue
        if NON_MUSIC_RE.search(ev["raw_title"]):
            continue

        vid = ev["video_id"]
        chan = ev["raw_channel"]
        norm_c = normalize_artist_name(chan).lower()
        reason = None
        if chan.lower().endswith("- topic"):
            reason = "topic"
        elif vid and (vid in library or vid in ytm_vids):
            reason = "known_music_vid"
        elif norm_c and len(norm_c) >= 3 and norm_c in ytm_artists:
            reason = "known_ytm_artist"
        elif chan.lower().endswith("vevo") or is_uploader_channel(chan):
            reason = "music_label_or_vevo"
        elif MUSIC_TITLE_RE.search(ev["raw_title"]):
            reason = "music_title_sig"

        if reason:
            ev["source"] = "yt_music"
            yt_match_reasons[reason] += 1
            music_indices.append(i)

    # Compute exact gap strictly between consecutive music events (ytm + verified yt_music)
    for pos, idx_ev in enumerate(music_indices):
        if pos + 1 < len(music_indices):
            next_ev = all_events[music_indices[pos + 1]]
            delta = (next_ev["dt"] - all_events[idx_ev]["dt"]).total_seconds()
            all_events[idx_ev]["gap_to_next_sec"] = round(delta, 1) if 0 <= delta <= 7200 else None
        else:
            all_events[idx_ev]["gap_to_next_sec"] = None

    combined_events = []
    resolved_via_library = 0
    resolved_via_split = 0
    unresolved_release = 0

    for idx_ev in music_indices:
        ev = all_events[idx_ev]
        raw_channel = ev["raw_channel"]
        raw_title = ev["raw_title"]
        vid = ev["video_id"]

        is_topic = raw_channel.lower().endswith("- topic")
        is_generic = is_generic_release_channel(raw_channel)
        is_uploader = is_uploader_channel(raw_channel)

        title = clean_track_title(raw_title)
        artist = normalize_artist_name(raw_channel)
        album = None
        resolution_source = "topic" if is_topic else "channel"

        lib_entry = library.get(vid) if vid else None
        if lib_entry and (is_generic or is_uploader or not artist):
            if lib_entry["primary_artist"]:
                artist = lib_entry["primary_artist"]
                resolution_source = "library_csv"
                resolved_via_library += 1
            if lib_entry["title"]:
                title = lib_entry["title"]
            if lib_entry["album"]:
                album = lib_entry["album"]
        elif is_generic or is_uploader or not artist:
            split = split_artist_title_from_raw(raw_title)
            if split:
                artist, title = split
                resolution_source = "title_split"
                resolved_via_split += 1
            elif is_generic:
                artist = ""
                resolution_source = "unresolved_release"
                unresolved_release += 1
        else:
            split = split_artist_title_from_raw(raw_title)
            if split and split[0].lower() == artist.lower():
                title = split[1]

        # Skip permanently deleted videos with no title and no artist (e.g. raw URL only)
        if title.startswith("https://www.youtube.com/watch") and not artist:
            continue

        combined_events.append({
            "timestamp": ev["dt"].isoformat(),
            "year": ev["dt"].year,
            "source": ev["source"],
            "video_id": vid,
            "channel_id": ev["channel_id"],
            "title": title,
            "artist": artist,
            "album": album,
            "raw_title": raw_title,
            "raw_channel": raw_channel,
            "is_topic": is_topic,
            "is_generic_release": is_generic,
            "resolution_source": resolution_source,
            "gap_to_next_sec": ev["gap_to_next_sec"],
            "playlists": playlists_map.get(vid, []) if vid else [],
        })

    out_path = "data/raw_events_clean.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(combined_events, f, ensure_ascii=False, separators=(",", ":"))

    by_year = Counter(e["year"] for e in combined_events)
    y2026 = [e for e in combined_events if e["year"] == 2026]
    y2026_ytm = sum(1 for e in y2026 if e["source"] == "ytm")
    y2026_yt = sum(1 for e in y2026 if e["source"] == "yt_music")
    skips_30 = sum(1 for e in y2026 if e["gap_to_next_sec"] is not None and e["gap_to_next_sec"] < 30)
    skips_10 = sum(1 for e in y2026 if e["gap_to_next_sec"] is not None and e["gap_to_next_sec"] < 10)
    top_2026_artists = Counter(e["artist"] for e in y2026 if e["artist"]).most_common(15)

    print(f"Saved {len(combined_events)} combined music events -> {out_path}")
    print(f"Years breakdown: {dict(sorted(by_year.items()))}")
    print(f"2026 combined: {len(y2026)} (YTM={y2026_ytm}, Regular YT Music={y2026_yt}) | <30s skips: {skips_30} | <10s fast skips: {skips_10}")
    print(f"Regular YT classification reasons (all years): {dict(yt_match_reasons)}")
    print(f"Resolutions: library={resolved_via_library}, title_split={resolved_via_split}, unresolved_release={unresolved_release}")
    print(f"Top 15 combined 2026 artists: {top_2026_artists}")


if __name__ == "__main__":
    main()
