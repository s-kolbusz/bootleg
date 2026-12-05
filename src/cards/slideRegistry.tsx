import type { ReactNode } from "react";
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

export function renderSlideContent(
  index: number,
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
  }
): { backdrop: ReactNode; content: ReactNode; audioKey: string } {
  const backdrop = <SlideBackdrop index={index} theme={theme} />;
  const tone = options?.tone || "roast";

  switch (index) {
    case 0:
      return { backdrop, content: <Slide01Intro data={data} theme={theme} lang={lang} tone={tone} />, audioKey: "intro" };
    case 1:
      return { backdrop, content: <Slide02Minutes data={data} theme={theme} lang={lang} tone={tone} />, audioKey: "minutes" };
    case 2:
      return { backdrop, content: <Slide03Microgenres data={data} theme={theme} lang={lang} tone={tone} />, audioKey: "microgenres" };
    case 3:
      return { backdrop, content: <Slide04SoundCities data={data} theme={theme} lang={lang} tone={tone} />, audioKey: "cities" };
    case 4:
      return {
        backdrop,
        content: <Slide05Eras data={data} theme={theme} lang={lang} onSelectTrack={options?.onSelectTrack} tone={tone} />,
        audioKey: "eras",
      };
    case 5:
      return {
        backdrop,
        content: (
          <Slide06TopArtistHero
            data={data}
            theme={theme}
            lang={lang}
            isExport={options?.isExport}
            quizPicked={options?.quizPicked}
            onPickQuiz={options?.onPickQuiz}
            tone={tone}
          />
        ),
        audioKey: "top_artist",
      };
    case 6:
      return {
        backdrop,
        content: <Slide07TopArtistsList data={data} theme={theme} lang={lang} onSelectArtist={options?.onSelectArtist} tone={tone} />,
        audioKey: "top_artists",
      };
    case 7:
      return {
        backdrop,
        content: <Slide08TopTracks data={data} theme={theme} lang={lang} onSelectTrack={options?.onSelectTrack} tone={tone} />,
        audioKey: "top_tracks",
      };
    case 8:
      return { backdrop, content: <Slide09Obsessions data={data} theme={theme} lang={lang} tone={tone} />, audioKey: "obsessions" };
    case 9:
      return { backdrop, content: <Slide10Personality data={data} theme={theme} lang={lang} tone={tone} />, audioKey: "personality" };
    case 10:
      return { backdrop, content: <Slide11Discoveries data={data} theme={theme} lang={lang} tone={tone} />, audioKey: "discoveries" };
    default:
      return { backdrop, content: <Slide12MasterSummary data={data} theme={theme} lang={lang} tone={tone} />, audioKey: "summary" };
  }
}
