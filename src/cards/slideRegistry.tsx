import type { ReactNode } from "react";
import type { CopyChoice } from "../lib/cards/copyPool";
import type { ArtistRecord, Lang, PosterPalette, Tone, TrackRecord, WrappedDataset } from "../types/wrapped";
import { Slide01Intro } from "./Slide01Intro";
import { Slide02Minutes } from "./Slide02Minutes";
import { Slide03Microgenres } from "./Slide03Microgenres";
import { Slide04SoundCities } from "./Slide04SoundCities";
import { Slide05Eras } from "./Slide05Eras";
import { Slide06TopArtistHero } from "./Slide06TopArtistHero";
import { Slide07TopArtistsList } from "./Slide07TopArtistsList";
import { Slide08TopTracks } from "./Slide08TopTracks";
import { Slide09Obsessions } from "./Slide09Obsessions";
import { Slide10Personality } from "./Slide10Personality";
import { Slide11Discoveries } from "./Slide11Discoveries";
import { Slide12MasterSummary } from "./Slide12MasterSummary";
import { SlideComebacks } from "./SlideComebacks";
import { SlideFirstTrack } from "./SlideFirstTrack";
import { SlideLongForms } from "./SlideLongForms";
import { SlideLoopOfYear } from "./SlideLoopOfYear";
import { SlideMostLoyal } from "./SlideMostLoyal";
import { SlideSearched } from "./SlideSearched";
import { SlideTopGuest } from "./SlideTopGuest";
import { SlideYearLongTrack } from "./SlideYearLongTrack";
import { SlideDrop, SlideRise } from "./SlideYearShift";

function SlideBackdrop({ index, theme }: { index: number; theme: PosterPalette }) {
  const stroke1 = theme.isLight ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.05)";
  const stroke2 = theme.isLight ? "rgba(0,0,0,0.045)" : `${theme.accent}18`;
  const block1 = theme.isLight ? "rgba(0,0,0,0.04)" : `${theme.secondary}14`;

  switch (index % 4) {
    case 0:
      return (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div
            style={{ backgroundColor: stroke2 }}
            className="absolute -top-[180px] -right-[220px] w-[760px] h-[340px] rounded-full -rotate-[24deg]"
          />
          <div
            style={{ backgroundColor: block1 }}
            className="absolute -bottom-[160px] -left-[220px] w-[700px] h-[280px] rounded-full -rotate-[24deg]"
          />
        </div>
      );
    case 1:
      return (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div
            style={{ borderColor: stroke1 }}
            className="absolute -top-[280px] -right-[240px] w-[900px] h-[900px] rounded-full border-[52px]"
          />
          <div
            style={{ borderColor: stroke2 }}
            className="absolute -bottom-[320px] -left-[240px] w-[800px] h-[800px] rounded-full border-[44px]"
          />
        </div>
      );
    case 2:
      return (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div
            style={{ backgroundColor: stroke1 }}
            className="absolute top-[120px] -right-[140px] w-[420px] h-[640px] rounded-[64px]"
          />
          <div
            style={{ backgroundColor: block1 }}
            className="absolute bottom-[160px] -left-[120px] w-[360px] h-[480px] rounded-[56px]"
          />
        </div>
      );
    default:
      return (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div
            style={{ borderColor: stroke2 }}
            className="absolute top-[160px] left-1/2 -translate-x-1/2 w-[1180px] h-[1180px] rounded-full border-[2px]"
          />
          <div
            style={{ backgroundColor: stroke1 }}
            className="absolute -bottom-[120px] right-[48px] w-[520px] h-[220px] rounded-full rotate-[14deg]"
          />
        </div>
      );
  }
}

/** Keys of `slide_audio` per card id (the stored datasets use these, so they stay). */
const AUDIO_KEYS: Record<string, string> = {
  "top-artist": "top_artist",
  "top-artists": "top_artists",
  "top-tracks": "top_tracks",
};

/**
 * One card by id. `position` is its place in the list being shown: palette and
 * backdrop follow the position (spec etap 3, ch. 4), not the card.
 */
export function renderSlideContent(
  cardId: string,
  position: number,
  data: WrappedDataset,
  theme: PosterPalette,
  lang: Lang,
  options?: {
    onSelectTrack?: (track: TrackRecord) => void;
    onSelectArtist?: (artist: ArtistRecord) => void;
    isExport?: boolean;
    quizPicked?: string | null;
    onPickQuiz?: (name: string) => void;
    tone?: Tone;
    /** The pool texts of this result (`chooseCopy`); without it every card shows its own text. */
    copy?: CopyChoice;
  }
): { backdrop: ReactNode; content: ReactNode; audioKey: string } {
  const backdrop = <SlideBackdrop index={position} theme={theme} />;
  const tone = options?.tone || "roast";
  const audioKey = AUDIO_KEYS[cardId] ?? cardId;
  const props = { data, theme, lang, tone };
  const copy = options?.copy?.[cardId];

  let content: ReactNode;
  switch (cardId) {
    case "intro":
      content = <Slide01Intro {...props} />;
      break;
    case "minutes":
      content = <Slide02Minutes {...props} copy={copy} />;
      break;
    case "microgenres":
      content = <Slide03Microgenres {...props} copy={copy} />;
      break;
    case "cities":
      content = <Slide04SoundCities {...props} copy={copy} />;
      break;
    case "eras":
      content = <Slide05Eras {...props} copy={copy} onSelectTrack={options?.onSelectTrack} />;
      break;
    case "top-artist":
      content = (
        <Slide06TopArtistHero {...props} copy={copy} isExport={options?.isExport} quizPicked={options?.quizPicked} onPickQuiz={options?.onPickQuiz} />
      );
      break;
    case "top-artists":
      content = <Slide07TopArtistsList {...props} copy={copy} onSelectArtist={options?.onSelectArtist} />;
      break;
    case "top-tracks":
      content = <Slide08TopTracks {...props} copy={copy} onSelectTrack={options?.onSelectTrack} />;
      break;
    case "obsessions":
      content = <Slide09Obsessions {...props} copy={copy} />;
      break;
    case "personality":
      content = <Slide10Personality {...props} copy={copy} />;
      break;
    case "discoveries":
      content = <Slide11Discoveries {...props} copy={copy} />;
      break;
    case "first-track":
      content = <SlideFirstTrack {...props} copy={copy} />;
      break;
    case "long-forms":
      content = <SlideLongForms {...props} copy={copy} />;
      break;
    case "top-guest":
      content = <SlideTopGuest {...props} copy={copy} />;
      break;
    case "year-long-track":
      content = <SlideYearLongTrack {...props} copy={copy} />;
      break;
    case "searched":
      content = <SlideSearched {...props} copy={copy} />;
      break;
    case "loop-of-year":
      content = <SlideLoopOfYear {...props} copy={copy} />;
      break;
    case "comebacks":
      content = <SlideComebacks {...props} copy={copy} />;
      break;
    case "rise":
      content = <SlideRise {...props} copy={copy} />;
      break;
    case "drop":
      content = <SlideDrop {...props} copy={copy} />;
      break;
    case "most-loyal":
      content = <SlideMostLoyal {...props} copy={copy} />;
      break;
    default:
      content = <Slide12MasterSummary {...props} />;
  }
  return { backdrop, content, audioKey };
}
