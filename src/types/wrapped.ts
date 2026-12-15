export type Lang = "pl" | "en";
export type Tone = "classic" | "roast";
export type ExportFormat = "stories" | "carousel";

export type ColorwayId =
  | "wrapped-mix"
  | "yt-crimson"
  | "acid-lime"
  | "ultraviolet"
  | "cobalt-night"
  | "solar-cream";

export interface PosterPalette {
  id: string;
  namePl: string;
  nameEn: string;
  isLight: boolean;
  bg: string;
  surface: string;
  surfaceStrong: string;
  text: string;
  textMuted: string;
  accent: string;
  accentText: string;
  secondary: string;
  stroke: string;
}

export interface ArtistRecord {
  rank?: number;
  name: string;
  plays: number;
  minutes: number;
  hours: number;
  active_days: number;
  skip_rate_pct: number;
  microgenres: string[];
  primary_genre_pl: string;
  primary_genre_en: string;
  image: string | null;
  alltime_plays: number;
  years_active: number[];
  fan_percentile?: { pl: string; en: string; short: string };
  top_track_title?: string | null;
  audio_url?: string | null;
  prior_plays?: number;
  years_count?: number;
}

export interface TrackRecord {
  rank?: number;
  title: string;
  artist: string;
  plays: number;
  distinct_days?: number;
  minutes: number;
  year: number | null;
  cover: string | null;
  preview_url: string | null;
  primary_genre_pl: string;
  primary_genre_en: string;
}

export interface MicrogenreRecord {
  id: string;
  label_pl: string;
  label_en: string;
  desc_pl: string;
  desc_en: string;
  family: string;
  plays: number;
  artist_count?: number;
  share_pct: number;
  tracks: number;
  top_artists: { name: string; image: string | null }[];
}

export interface SoundCityRecord {
  id: string;
  name_pl: string;
  name_en: string;
  sub_pl: string;
  sub_en: string;
  plays: number;
  share_pct: number;
  top_artists: ArtistRecord[];
  top_tags: string[];
}

export interface ListeningPersonality {
  code: string;
  archetype_id?: string;
  pl: { title: string; tagline: string };
  en: { title: string; tagline: string };
  axes: {
    id: string;
    left_pl: string;
    right_pl: string;
    left_en: string;
    right_en: string;
    score: number;
  }[];
}

export interface TodSlot {
  slot: "morning" | "afternoon" | "late_night";
  plays: number;
  share_pct: number;
  top_artist: ArtistRecord | null;
  top_track: TrackRecord | null;
  top_genre_pl: string;
  top_genre_en: string;
  top_artists_list: [string, number][];
}

export interface EraRecord {
  id: string;
  months_pl: string;
  months_en: string;
  title_pl: string;
  title_en: string;
  sub_pl?: string;
  sub_en?: string;
  plays: number;
  minutes: number;
  top_genres_pl: string[];
  top_genres_en: string[];
  top_artist: ArtistRecord | null;
  top_artist_season_plays?: number;
  breakout_artist?: ArtistRecord | null;
  breakout_season_plays?: number;
  breakout_year_share_pct?: number;
  top_track: TrackRecord | null;
}

export interface SlideAudio {
  title: string;
  artist: string;
  preview_url: string;
  cover: string | null;
}

export interface WhiplashReceipt {
  date: string;
  time: string;
  gap_min: number;
  from_artist: string;
  from_title: string;
  to_artist: string;
  to_title: string;
}

/** An artist on the most-loyal card: whole history, months with at least 3 plays. */
export interface LoyalArtist {
  name: string;
  image: string | null;
  /** Calendar months (local time) with at least 3 plays. */
  months: number;
  /** Plays (play, loop, long) over the whole history. */
  plays: number;
  /** Plays per year, first to last year of the history. */
  by_year: { year: number; plays: number }[];
  /** The most qualifying months in a row (optional: saved before the design rework). */
  longest_streak?: number;
  /** "YYYY-MM" of the first play in the history. */
  first_month?: string;
}

export interface MostLoyal {
  /** Months with any data in the export (the denominator). */
  months_with_data: number;
  /** Best first: months, then plays. At most 4. */
  artists: LoyalArtist[];
}

/** The track with the most loop repeats over the whole year (not card 09's one-day record). */
export interface LoopOfYear {
  title: string;
  artist: string;
  cover: string | null;
  /** Extra repeats summed over the year (sum of loopCount - 1). */
  extra_plays: number;
  /** Days with a loop of this track. */
  loop_days: number;
  /** The day with the most extra repeats, and how many. */
  best_day: string;
  best_day_extra: number;
  /** Every day with a loop of this track, oldest first. */
  loop_dates: string[];
  /** The longest single run (plays in a row, loopCount) and its day. Optional: saved before the design rework. */
  longest_run?: number;
  longest_run_day?: string;
}

/** An artist the listener returned to after a break (intent > 0). */
export interface ComebackArtist {
  name: string;
  image: string | null;
  /** Returns in the year after at least 7 days without a play (play days 8+ apart). */
  returns: number;
  /** The longest break that ended in the year, in days without a play, and the day it ended. */
  longest_gap_days: number;
  longest_gap_return: string;
  /** Plays in the year. */
  plays: number;
  /** Every return in the year, oldest first. */
  return_dates: string[];
  /** Plays on the day of the longest return, and the track played most that day. Optional: saved before the design rework. */
  return_day_plays?: number;
  return_track?: string;
}

/** One artist's plays this year and the year before. */
export interface YearShift {
  name: string;
  image: string | null;
  prev_plays: number;
  plays: number;
  /** Plays per calendar month (0 = January), the year before and this year. */
  by_month: { prev: number[]; now: number[] };
  /** Rank among all artists by plays, the year before and this year (1 = most played; null = no plays). Optional: saved before the design rework. */
  prev_rank?: number | null;
  rank?: number | null;
}

export interface YearShifts {
  /** The history has plays in the year before. */
  previous_year: boolean;
  /** Candidates, most interesting first. At most 3. */
  artists: YearShift[];
  /** Months with any data in the year before and in this year (rise and drop need both nearly full). */
  months: { prev: number; now: number };
}

/** The first play of the year (first 3 local days), spec etap 3 ch. 5. */
export interface FirstTrack {
  title: string;
  artist: string;
  cover: string | null;
  /** Local "YYYY-MM-DD" and "HH:MM" of the play. */
  date: string;
  time: string;
  /** Plays of the song (versions summed) in the year after this one. */
  later_plays: number;
  /** The last day of the year the song was played. */
  last_play: string;
  /** Plays of the song per calendar month of the year (0 = January), the first play included. */
  by_month: number[];
  /** The artist's plays in the year and rank among all artists (1 = most played). */
  artist_plays: number;
  /** null = the artist is outside the dataset's own ranking (`top_artists`), so no rank is shown. */
  artist_rank: number | null;
  /** The artist's plays per calendar month of the year (0 = January). */
  artist_by_month?: number[];
  /** The next play of anything after the first one; null = there was none. */
  next_play?: { title: string; artist: string; date: string; time: string } | null;
  /** The artist's next play after the first one (any track); null = there was none. */
  artist_next?: { title: string; date: string; time: string } | null;
  /** What followed on that first day: the first plays in order, this one first. At most 4. */
  first_day: { title: string; artist: string; time: string }[];
  /** Plays on that first day. */
  first_day_plays: number;
}

/** A guest on other artists' recordings (`recordings.guests`), plays in the year. */
export interface GuestArtist {
  name: string;
  image: string | null;
  /** Plays of recordings where they are a guest and not the main artist. */
  plays: number;
  /** Different songs they guest on. */
  tracks: number;
  /** Main artists they guested with, most played first. At most 3. */
  hosts: { name: string; image: string | null; plays: number }[];
  /** All the main artists they guested with. */
  host_count: number;
  /** Their most played guest spots. At most 3. */
  top_tracks: { title: string; artist: string; plays: number; image?: string | null }[];
  /** Their own plays as the main artist in the year. */
  own_plays: number;
}

export interface TopGuests {
  /** Plays in the year of recordings with at least one guest. */
  guest_plays: number;
  /** Share of the year's plays that had a guest, percent. */
  guest_share_pct: number;
  /** Most played first. At most 4. */
  guests: GuestArtist[];
}

/** A song present in the most months of the year (versions summed). */
export interface YearLongSong {
  title: string;
  artist: string;
  cover: string | null;
  /** Calendar months of the year with at least one play. */
  months: number;
  plays: number;
  /** Plays per calendar month (0 = January). */
  by_month: number[];
}

export interface YearLongTrack extends YearLongSong {
  /** Months of the year with any play at all (the denominator). */
  months_in_year: number;
  first_play: string;
  last_play: string;
  /** The most months in a row with a play. */
  longest_streak: number;
  /** The next songs by months, then plays. At most 2. */
  runners: YearLongSong[];
}

/** One set or concert (a `long` recording) played in the year. */
export interface LongFormItem {
  title: string;
  artist: string;
  channel: string;
  /** Length of the video in minutes. */
  length_min: number;
  /** Times it was started in the year, and the minutes listened. */
  plays: number;
  listened_min: number;
  /** The last day it was played. */
  last_day: string;
}

export interface LongForms {
  /** `long` entries in the year. */
  count: number;
  /** Different sets and concerts. */
  distinct: number;
  /** Minutes listened to long forms in the year. */
  minutes: number;
  /** Most listened first. At most 4. */
  items: LongFormItem[];
  /** The channel with the most long-form plays. */
  top_channel: { name: string; plays: number } | null;
  /** Long-form plays per calendar month (0 = January). */
  by_month: number[];
}

/** An artist the listener searched for and then played. */
export interface SearchedArtist {
  name: string;
  image: string | null;
  /** Confirmed searches in the year. */
  searches: number;
  /** The track most often played right after searching. */
  track: string;
  /** The artist's plays in the year. */
  plays: number;
  /** The day of the last search. */
  last_search: string;
}

export interface Searched {
  /** Searches in the year that ended in a play within 10 minutes. */
  count: number;
  /** Different artists searched for. */
  distinct_artists: number;
  /** Most searched first. At most 4. */
  artists: SearchedArtist[];
  /** Searches per calendar month (0 = January). */
  by_month: number[];
  /** The day with the most searches. */
  busiest_day: { date: string; count: number } | null;
}

export interface WrappedDataset {
  meta: {
    source: string;
    year: number;
    generated_at: string;
    /** createdAt of the extraction the dataset was built from; absent in datasets saved before 14.12.2026. */
    extract_id?: string;
    date_range: string[];
  };
  overview: {
    raw_starts: number;
    valid_plays: number;
    ytm_plays?: number;
    yt_music_plays?: number;
    ytm_minutes?: number;
    yt_music_minutes?: number;
    skips_under_30s: number;
    fast_skips_under_10s: number;
    brutal_skips_5s: number;
    skip_rate_pct: number;
    listened_minutes: number;
    listened_hours: number;
    nonstop_days: number;
    global_percentile: string;
    exact_duration_coverage_pct: number;
    unique_tracks: number;
    unique_artists: number;
    tagged_plays_pct: number;
    total_microgenres: number;
    multi_artist_scenes_count?: number;
    active_days: number;
    longest_streak_days: number;
    streak_range: string[];
    top10_artists_share_pct: number;
    one_play_artists: number;
    median_release_year: number;
    yoy_hours_growth_pct: number;
    avg_hours_per_active_day: number;
    active_days_pct_ytd: number;
    fresh_2025_2026_pct: number;
    dated_tracks_count: number;
    completion_rate_pct: number;
  };
  competitive: {
    league_pl: string;
    league_en: string;
    listening_age: number;
    mean_release_year?: number;
    listening_age_basis_pl?: string;
    listening_age_basis_en?: string;
    chaos_score: number;
    aux_score: number;
    underground_score: number;
    ghosting_pct: number;
    oldest_throwback: TrackRecord | null;
  };
  time_equivalents: {
    flights_waw_lon: number;
    lotr_marathons: number;
    work_months: number;
  };
  whiplash_receipts: WhiplashReceipt[];
  am_confessions: {
    total_plays: number;
    peak_night_date: string;
    peak_night_plays: number;
    top_tracks: { title: string; artist: string; plays: number }[];
  };
  flags: {
    red_flag_pl: string;
    red_flag_en: string;
    green_flag_pl: string;
    green_flag_en: string;
  };
  quiz_top_artist: {
    name: string;
    image: string | null;
    plays: number;
    is_winner: boolean;
  }[];
  listening_personality: ListeningPersonality;
  sound_cities: SoundCityRecord[];
  headline_scenes: {
    id: string;
    label_pl: string;
    label_en: string;
    plays: number;
    share_pct: number;
  }[];
  multi_year: {
    year: number;
    valid_plays: number;
    skips: number;
    hours: number;
    unique_artists: number;
  }[];
  microgenres: MicrogenreRecord[];
  chronobiology: {
    by_hour: Record<string, number>;
    by_weekday: { day_pl: string; day_en: string; plays: number }[];
    peak_hour: number;
    peak_hour_plays: number;
    busiest_weekday: { day_pl: string; day_en: string; plays: number };
    night_leaders: [string, number][];
    city_mapped_pct: number;
    morning: TodSlot;
    afternoon: TodSlot;
    late_night: TodSlot;
  };
  eras: EraRecord[];
  top_artists: ArtistRecord[];
  top_tracks: TrackRecord[];
  obsessions: {
    longest_loop: {
      title: string;
      artist: string;
      consecutive_plays: number;
      date: string;
      cover: string | null;
    };
    biggest_day_binge: {
      date: string;
      title: string;
      artist: string;
      plays: number;
      cover: string | null;
    };
    artist_marathons: {
      date: string;
      artist: string;
      plays: number;
      image: string | null;
    }[];
    peak_day: {
      date: string;
      plays: number;
      minutes: number;
      hours?: number;
      top_artists: [string, number][];
    };
    longest_sessions?: {
      date: string;
      end_date: string;
      start_time: string;
      end_time: string;
      hours: number;
      tracks: number;
      top_artists: [string, number][];
    }[];
    detected_loops?: {
      artist: string;
      title: string;
      estimated_plays: number;
      duration_sec: number;
      gap_sec: number;
      date: string;
      time: string;
    }[];
    detected_loop_sessions?: number;
    detected_loop_extra_plays?: number;
    most_consistent: ArtistRecord[];
  };
  skip_insights: {
    most_skipped: {
      name: string;
      raw_starts: number;
      skips: number;
      skip_rate_pct: number;
      image: string | null;
    }[];
    no_skip_icons: {
      name: string;
      raw_starts: number;
      valid_plays: number;
      skips: number;
      completion_pct: number;
      image: string | null;
    }[];
    brutal_victims?: { title: string; artist: string; skips: number }[];
  };
  breakthrough_artists: ArtistRecord[];
  veteran_artists: ArtistRecord[];
  monthly: {
    month: string;
    plays: number;
    minutes: number;
    unique_artists: number;
    top_artist: string;
    top_track: string;
    top_genre_pl: string;
    top_genre_en: string;
  }[];
  slide_audio: Record<string, SlideAudio | null>;
  /*
   * New cards (spec etap 3, batch 1), from the whole history. Optional: a
   * dataset saved before them (or the demo, or a gallery fixture) has none, and
   * the cards then have no data.
   */
  most_loyal?: MostLoyal;
  /** null = no loop in the year. */
  loop_of_year?: LoopOfYear | null;
  /** Best first: returns, then the longest break. At most 3. */
  comebacks?: ComebackArtist[];
  rise?: YearShifts;
  drop?: YearShifts;
  /*
   * New cards, batch 2. Optional for the same reason.
   */
  /** null = no play in the first 3 days of the year. */
  first_track?: FirstTrack | null;
  top_guest?: TopGuests;
  /** null = no play in the year. */
  year_long_track?: YearLongTrack | null;
  long_forms?: LongForms;
  searched?: Searched;
}
