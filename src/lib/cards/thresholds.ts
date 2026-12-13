/**
 * Every number that decides whether a card is shown (spec etap 3, ch. 5, U4).
 * Interest 1.0 means "exactly at the threshold"; above it interest grows
 * linearly with the measured value (value / threshold).
 *
 * Tuned by hand: change a number only with a reason written next to it.
 */
export const T = {
  /** U11: at least this many middle cards before the listener's own changes. */
  minMiddleCards: 5,

  /** Core cards (spec ch. 3): interest 1 whenever they have data. Data = list long enough to fill the card. */
  core: {
    /** Slide06: the quiz shows three artists. Spec ch. 5. */
    topArtistMin: 3,
    /** Slide07 lists five artists. Spec ch. 5. */
    topArtistsMin: 5,
    /** Slide08 lists five tracks. Spec ch. 5. */
    topTracksMin: 5,
  },

  microgenres: {
    /** Share of plays with a genre (`tagged_plays_pct`). Spec ch. 5: weak coverage loses to a number card (Fable review). */
    coveragePct: 40,
  },

  cities: {
    /** Share of plays mapped to a city (`city_mapped_pct`). Spec ch. 5. */
    coveragePct: 35,
  },

  eras: {
    /** Seasons with plays the card needs: its grid is at least two rows tall, one season leaves half of it empty (Slide05). */
    minSeasons: 2,
    /**
     * Dated tracks among the top 10 (`dated_tracks_count`, capped at 10 by build.ts).
     * The dataset keeps no share of dated plays, so this is the closest field: 5 of
     * the top 10 dated is half of the sample the listening age is computed from
     * (build.ts needs 3 to show it at all). Spec ch. 5 used 5 for hasData.
     */
    datedTracks: 5,
  },

  obsessions: {
    /** Hours of the longest session. Slide09 itself calls a session under 2 h "short" and drops the marathon line. */
    sessionHours: 2,
  },

  personality: {
    /** Valid plays in the year. archetype.ts trusts a "loop" archetype only from 500 plays (LOOP_MIN_PLAYS): below that the archetype rests on a small sample. */
    validPlays: 500,
  },

  discoveries: {
    /** Breakthrough artists (new in the history this year). Slide11 lists up to three, so three is a full block. */
    breakthroughs: 3,
    /** First year on record: every artist counts as new, so the card repeats the top artists. Fixed interest below the threshold. */
    firstYearInterest: 0.5,
  },

  /*
   * New cards, batch 1 (spec etap 3, ch. 5 and 6). They count plays of kind
   * play, loop and long (no skips), as extracted, over the whole history.
   */

  mostLoyal: {
    /** Spec ch. 5: the export needs at least 24 months with any data (`monthsWithData`), else "months with an artist" says little. */
    minMonthsWithData: 24,
    /** Spec ch. 6 (U7): a calendar month counts for an artist from this many plays in it. */
    monthPlays: 3,
    /** Spec ch. 5: interest 1 when the #1 has this many counted months. */
    topMonths: 24,
  },

  loopOfYear: {
    /**
     * Spec ch. 5: "a track played 3x in a row". The extraction stores `loopCount`
     * as the number of plays in the run (3..8, timing.ts loopK), so a run adds
     * loopCount - 1 extra repeats: 2 extra = 3 in a row.
     */
    minExtraInRun: 2,
    /** Spec ch. 5: interest 1 when one track has this many extra repeats (sum of loopCount - 1) in the year. */
    extraRepeats: 5,
  },

  comebacks: {
    /** Spec ch. 5: a return ends at least this many days without a play (play days 8+ apart). */
    gapDays: 7,
    /** Spec ch. 5 and 7: a return day needs a played recording with intent above this (intent.ts), so a one-day fluke never "comes back". */
    minIntent: 0,
    /** Spec ch. 5: interest 1 when one artist has this many returns in the year. */
    returns: 3,
    /** Owner's decision 13.12.2026: an artist needs this many plays in the year, so one play after years away is not a comeback. */
    minYearPlays: 10,
  },

  yearShift: {
    /**
     * Rise and drop compare two whole years: both need data in at least this
     * many calendar months, or a short export reads as a breakup (review, SEB-523).
     */
    minMonths: 10,
  },

  rise: {
    /** Spec ch. 5: plays the year before; fewer makes the artist a discovery (card 11), not a rise. */
    minPrevPlays: 20,
    /** Spec ch. 5: interest 1 at a gain of this many plays… */
    minGain: 200,
    /** …and at least this many times the year before. Interest is the smaller of the two ratios. */
    minFactor: 2,
  },

  drop: {
    /** Spec ch. 5: plays the year before. */
    minPrevPlays: 50,
    /** Spec ch. 5: interest 1 at a fall of this share of the year before (percent)… */
    minFallPct: 70,
    /** …and of at least this many plays. Interest is the smaller of the two ratios. */
    minFall: 40,
  },

  /*
   * New cards, batch 2 (spec etap 3, ch. 5). Same plays as batch 1, in the year.
   */

  firstTrack: {
    /** Spec ch. 5: the first play must fall in the first this many days of the year (local time). */
    days: 3,
    /** Spec ch. 5: interest 1 when the track was played this many more times in the year… */
    laterPlays: 5,
    /** …or when its artist is in the year's top this many. Interest is the larger of the two. */
    artistTopRank: 20,
  },

  topGuest: {
    /** Spec ch. 5: plays in the year of recordings with a guest, or there is nothing to rank. */
    minGuestPlays: 10,
    /** Spec ch. 5: interest 1 when the #1 guest has this many plays as a guest (never as the main artist). */
    guestPlays: 20,
  },

  yearLongTrack: {
    /** Spec ch. 5: months of the year with any play; a shorter year cannot show a track that lasted. */
    minMonthsInYear: 6,
    /** Review, SEB-524: the song itself needs a play in this many months, or the top-up rule could show "stayed all year" for a song heard in two. */
    minMonths: 6,
    /** Spec ch. 5: interest 1 when one song (versions summed) has a play in this many months of the year. */
    months: 8,
  },

  longForms: {
    /** Spec ch. 5: `long` entries in the year (sets and concerts over 20 minutes with a known length). */
    minEvents: 3,
    /** Spec ch. 5: interest 1 at this many. */
    events: 10,
  },

  searched: {
    /** Spec ch. 5: confirmed searches in the year. */
    minSearches: 5,
    /** Spec ch. 5: interest 1 at this many searches that ended in a play. */
    searches: 20,
    /** The extraction confirms a search by a play of the artist within 10 minutes (searches.ts); the card finds that play in the same window. */
    confirmMs: 10 * 60_000,
  },
} as const;
