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
} as const;
