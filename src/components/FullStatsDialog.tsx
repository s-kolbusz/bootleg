import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarBlank,
  Disc,
  Info,
  MagnifyingGlass,
  MicrophoneStage,
  MusicNotes,
  Repeat,
  Sparkle,
  X,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import type { Lang, WrappedDataset } from "../types/wrapped";
import { fmtNum, formatMicrogenreLabel, plPlural } from "../lib/i18n";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

interface FullStatsDialogProps {
  open: boolean;
  onClose: () => void;
  data: WrappedDataset;
  lang: Lang;
}

type TabId = "artists" | "tracks" | "genres" | "monthly";

export function FullStatsDialog({ open, onClose, data, lang }: FullStatsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [tab, setTab] = useState<TabId>("artists");
  const [query, setQuery] = useState("");
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredArtists = useMemo(() => {
    if (!normalizedQuery) return data.top_artists;
    return data.top_artists.filter(
      (a) =>
        a.name.toLowerCase().includes(normalizedQuery) ||
        a.primary_genre_pl.toLowerCase().includes(normalizedQuery) ||
        a.primary_genre_en.toLowerCase().includes(normalizedQuery)
    );
  }, [data.top_artists, normalizedQuery]);

  const filteredTracks = useMemo(() => {
    if (!normalizedQuery) return data.top_tracks;
    return data.top_tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(normalizedQuery) ||
        t.artist.toLowerCase().includes(normalizedQuery)
    );
  }, [data.top_tracks, normalizedQuery]);

  const filteredGenres = useMemo(() => {
    if (!normalizedQuery) return data.microgenres;
    return data.microgenres.filter(
      (g) =>
        g.label_pl.toLowerCase().includes(normalizedQuery) ||
        g.label_en.toLowerCase().includes(normalizedQuery) ||
        g.top_artists.some((x) => x.name.toLowerCase().includes(normalizedQuery))
    );
  }, [data.microgenres, normalizedQuery]);

  const maxArtistPlays = Math.max(1, data.top_artists[0]?.plays ?? 1);
  const maxTrackPlays = Math.max(1, data.top_tracks[0]?.plays ?? 1);
  const maxGenrePlays = Math.max(1, data.microgenres[0]?.plays ?? 1);
  const maxMonthMinutes = Math.max(1, ...data.monthly.map((m) => m.minutes));
  const peakMonth = useMemo(() => {
    if (!data.monthly.length) return null;
    return data.monthly.reduce((best, cur) => (cur.minutes > best.minutes ? cur : best), data.monthly[0]);
  }, [data.monthly]);

  const tabs = [
    { id: "artists" as const, icon: MicrophoneStage, pl: "Artyści (50)", en: "Artists (50)" },
    { id: "tracks" as const, icon: MusicNotes, pl: "Utwory (50)", en: "Tracks (50)" },
    {
      id: "genres" as const,
      icon: Sparkle,
      pl: `Gatunki (${data.microgenres.length})`,
      en: `Genres (${data.microgenres.length})`,
    },
    { id: "monthly" as const, icon: CalendarBlank, pl: "Miesiące", en: "Monthly" },
  ];

  const activeResultCount =
    tab === "artists"
      ? filteredArtists.length
      : tab === "tracks"
      ? filteredTracks.length
      : tab === "genres"
      ? filteredGenres.length
      : data.monthly.length;

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="full-stats-title"
      onClose={onClose}
      className="mt-auto mb-0 mx-auto w-full max-w-[780px] sm:m-auto sm:w-[min(94vw,780px)] max-h-[88dvh] rounded-t-[28px] sm:rounded-[28px] studio-surface text-[#f8f7f3] border border-white/15 p-0 overflow-hidden"
    >
      <div
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        className="flex flex-col max-h-[88dvh]"
      >
        {/* Mobile grab handle */}
        <div aria-hidden="true" className="w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 px-4 pt-3 pb-3.5 sm:px-6 sm:py-5 border-b border-white/[0.08]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 id="full-stats-title" className="font-display text-lg sm:text-xl font-black tracking-tight">
                {lang === "pl" ? "Pełne archiwum 2026" : "Full 2026 Breakdown"}
              </h1>
              <button
                type="button"
                aria-expanded={infoOpen}
                onClick={() => setInfoOpen((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                  infoOpen
                    ? "bg-white/15 border-white/25 text-white"
                    : "bg-white/[0.05] border-white/10 text-[#b5b4c2] hover:text-white"
                }`}
              >
                <Info size={13} weight="bold" aria-hidden="true" />
                <span>{lang === "pl" ? "Jak liczymy?" : "Methodology"}</span>
              </button>
            </div>
            <p className="text-xs text-[#b5b4c2] font-semibold mt-1 tabular-nums">
              {fmtNum(data.overview.valid_plays, lang)}{" "}
              {lang === "pl" ? plPlural(data.overview.valid_plays, "odsłuch", "odsłuchy", "odsłuchów") : "valid plays"} ·{" "}
              {fmtNum(data.overview.listened_minutes, lang)}&nbsp;min · {data.overview.total_microgenres}{" "}
              {lang === "pl"
                ? plPlural(data.overview.total_microgenres, "mikrogatunek", "mikrogatunki", "mikrogatunków")
                : "microgenres"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={lang === "pl" ? "Zamknij statystyki" : "Close stats"}
            className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center transition-transform active:scale-95 shrink-0 cursor-pointer"
          >
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {/* Collapsible Methodology Box */}
        <AnimatePresence initial={false}>
          {infoOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="shrink-0 overflow-hidden border-b border-white/[0.08] bg-white/[0.03]"
            >
              <p className="px-4 py-3 sm:px-6 text-xs text-[#c7c5d4] leading-relaxed">
                {lang === "pl"
                  ? `Połączono YouTube Music (${fmtNum(data.overview.ytm_plays ?? data.overview.valid_plays, lang)} odsłuchów) oraz odfiltrowaną muzykę ze zwykłego YouTube (${fmtNum(data.overview.yt_music_plays ?? 0, lang)} teledysków, setów i kanałów Topic). Pominięto przewinięcia poniżej 10\u00a0s. Ponieważ Takeout nie zapisuje czasu trwania sesji i nadpisuje wpis przy cofnięciu utworu, ukryte pętle wykrywamy tam, gdzie odstęp do kolejnego odtworzenia jest wielokrotnością długości numeru.`
                  : `Combined YouTube Music (${fmtNum(data.overview.ytm_plays ?? data.overview.valid_plays, lang)} plays) plus verified music from regular YouTube (${fmtNum(data.overview.yt_music_plays ?? 0, lang)}). Skips <10s are excluded. Because Takeout omits session duration and overwrites single entries on rewinds, repeat loops are inferred where gaps match clean multiples of track length.`}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sliding Pill Tabs + Live Search */}
        <div className="shrink-0 px-4 py-3 sm:px-6 border-b border-white/[0.08] space-y-2.5">
          <div
            className="flex items-center gap-1 p-1 rounded-2xl bg-black/40 border border-white/[0.08] overflow-x-auto studio-scroll"
            role="tablist"
          >
            {tabs.map((item) => {
              const active = tab === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className={`relative flex-1 min-w-fit inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                    active ? "text-white" : "text-[#9b9aad] hover:text-white"
                  }`}
                >
                  {active && open && (
                    <motion.span
                      layoutId="stats-tab-indicator"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-[#ff1e42] shadow-[0_4px_16px_rgba(255,30,66,0.35)]"
                    />
                  )}
                  <Icon size={14} weight={active ? "fill" : "bold"} className="relative z-10" aria-hidden="true" />
                  <span className="relative z-10">{lang === "pl" ? item.pl : item.en}</span>
                </button>
              );
            })}
          </div>

          {tab !== "monthly" && (
            <div className="relative flex items-center">
              <MagnifyingGlass
                size={15}
                weight="bold"
                className="absolute left-3.5 text-[#8d8c9e] pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  tab === "artists"
                    ? lang === "pl"
                      ? "Szukaj wykonawcy lub gatunku..."
                      : "Filter artists or genres..."
                    : tab === "tracks"
                    ? lang === "pl"
                      ? "Szukaj utworu lub artysty..."
                      : "Filter tracks or artists..."
                    : lang === "pl"
                    ? "Szukaj mikrogatunku lub artysty..."
                    : "Filter microgenres..."
                }
                className="w-full pl-9 pr-20 py-2 rounded-xl bg-black/45 border border-white/10 focus:border-[#ff1e42] focus:outline-none text-xs font-semibold text-white placeholder:text-[#7c7b8e] transition-colors"
              />
              <div className="absolute right-2.5 flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#7c7b8e] tabular-nums">{activeResultCount}</span>
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label={lang === "pl" ? "Wyczyść wyszukiwanie" : "Clear search"}
                    className="w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                  >
                    <X size={11} weight="bold" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 overflow-y-auto studio-scroll p-4 sm:px-6 sm:py-5 space-y-2 flex-1">
          {tab === "artists" && (
            <>
              {filteredArtists.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#8d8c9e]">
                  {lang === "pl" ? "Brak wyników dla tego zapytania." : "No matching artists found."}
                </div>
              ) : (
                filteredArtists.map((a) => {
                  const pct = Math.max(4, Math.round((a.plays / maxArtistPlays) * 100));
                  const rankNum = a.rank ?? 0;
                  return (
                    <div
                      key={a.name}
                      className="relative overflow-hidden rounded-2xl bg-white/[0.04] hover:bg-white/[0.06] border border-white/[0.07] px-3.5 py-2.5 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`font-display font-black text-xs w-6 text-right shrink-0 tabular-nums ${
                              rankNum > 0 && rankNum <= 3 ? "text-[#ff4775]" : "text-[#8d8c9e]"
                            }`}
                          >
                            {a.rank}
                          </span>
                          {a.image ? (
                            <img
                              src={a.image}
                              alt=""
                              loading="lazy"
                              className="w-10 h-10 rounded-full object-cover bg-white/10 shrink-0 ring-1 ring-white/15"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center font-display font-black text-xs text-white/70 shrink-0">
                              {a.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-sm truncate text-white">{a.name}</div>
                            <div className="text-xs text-[#9b9aad] truncate">
                              {lang === "pl" ? a.primary_genre_pl : a.primary_genre_en}
                            </div>
                          </div>
                        </div>
                        <div className="text-right text-xs shrink-0 tabular-nums">
                          <div className="font-extrabold text-white">{fmtNum(a.plays, lang)}x</div>
                          <div className="text-[#9b9aad]">{a.hours}&nbsp;h</div>
                        </div>
                      </div>
                      <div className="mt-2 h-1 w-full rounded-full bg-white/[0.05] overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full rounded-full ${
                            rankNum > 0 && rankNum <= 3 ? "bg-[#ff1e42]" : "bg-white/25"
                          }`}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {tab === "tracks" && (
            <>
              {(data.obsessions.detected_loops?.length ?? 0) > 0 && !normalizedQuery && (
                <div className="mb-3 p-4 rounded-2xl bg-[#ff1e42]/10 border border-[#ff1e42]/30">
                  <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 font-display text-xs font-extrabold uppercase tracking-wider text-[#ff6b81]">
                      <Repeat size={14} weight="bold" aria-hidden="true" />
                      <span>{lang === "pl" ? "Wykryte sesje na zapętleniu" : "Detected Repeat-1 Sessions"}</span>
                    </span>
                    <span className="text-[11px] text-[#d2d0df] font-semibold tabular-nums">
                      {data.obsessions.detected_loop_sessions} {lang === "pl" ? "sesji" : "sessions"} (+
                      {data.obsessions.detected_loop_extra_plays}{" "}
                      {lang === "pl" ? "ukrytych powtórek" : "hidden replays"})
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {data.obsessions.detected_loops?.slice(0, 5).map((lp) => (
                      <div
                        key={`${lp.artist}-${lp.title}-${lp.date}`}
                        className="flex items-center justify-between gap-3 text-xs py-1 border-t border-white/[0.06] first:border-t-0"
                      >
                        <span className="truncate font-semibold text-white">
                          {lp.artist} · {lp.title}
                        </span>
                        <span className="shrink-0 text-[#b5b4c2] tabular-nums">
                          <strong className="text-white">~{lp.estimated_plays}x</strong> ({lp.gap_sec}&nbsp;s /{" "}
                          {lp.duration_sec}&nbsp;s)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {filteredTracks.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#8d8c9e]">
                  {lang === "pl" ? "Brak utworów pasujących do wyszukiwania." : "No matching tracks found."}
                </div>
              ) : (
                filteredTracks.map((t) => {
                  const pct = Math.max(4, Math.round((t.plays / maxTrackPlays) * 100));
                  const rankNum = t.rank ?? 0;
                  return (
                    <div
                      key={`${t.artist}-${t.title}`}
                      className="rounded-2xl bg-white/[0.04] hover:bg-white/[0.06] border border-white/[0.07] px-3.5 py-2.5 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`font-display font-black text-xs w-6 text-right shrink-0 tabular-nums ${
                              rankNum > 0 && rankNum <= 3 ? "text-[#ff4775]" : "text-[#8d8c9e]"
                            }`}
                          >
                            {t.rank}
                          </span>
                          {t.cover ? (
                            <img
                              src={t.cover}
                              alt=""
                              loading="lazy"
                              className="w-10 h-10 rounded-lg object-cover bg-white/10 shrink-0 ring-1 ring-white/15"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center text-white/55 shrink-0">
                              <Disc size={18} weight="duotone" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-sm truncate text-white">{t.title}</div>
                            <div className="text-xs text-[#9b9aad] truncate">{t.artist}</div>
                          </div>
                        </div>
                        <div className="text-right text-xs shrink-0 tabular-nums">
                          <div className="font-extrabold text-white">{fmtNum(t.plays, lang)}x</div>
                          <div className="text-[#9b9aad]">{fmtNum(t.minutes, lang)}&nbsp;min</div>
                        </div>
                      </div>
                      <div className="mt-2 h-1 w-full rounded-full bg-white/[0.05] overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full rounded-full ${
                            rankNum > 0 && rankNum <= 3 ? "bg-[#ff1e42]" : "bg-white/25"
                          }`}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {tab === "genres" && (
            <>
              {filteredGenres.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#8d8c9e]">
                  {lang === "pl" ? "Brak mikrogatunków pasujących do hasła." : "No matching microgenres found."}
                </div>
              ) : (
                filteredGenres.map((m, i) => {
                  const pct = Math.max(3, Math.round((m.plays / maxGenrePlays) * 100));
                  return (
                    <div
                      key={m.id}
                      className="rounded-2xl bg-white/[0.04] hover:bg-white/[0.06] border border-white/[0.07] px-4 py-3 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate text-white">
                            <span className="font-display text-xs text-[#ff6b81] mr-2 tabular-nums">#{i + 1}</span>
                            {formatMicrogenreLabel(lang === "pl" ? m.label_pl : m.label_en)}
                          </div>
                          <div className="text-xs text-[#9b9aad] mt-0.5 truncate">
                            {m.top_artists.map((x) => x.name).join(", ")}
                          </div>
                        </div>
                        <div className="text-right text-xs shrink-0 tabular-nums">
                          <div className="font-extrabold text-white">{fmtNum(m.plays, lang)}x</div>
                          <div className="text-[#9b9aad]">
                            {m.tracks} {lang === "pl" ? "utw." : "tr."}
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 h-1 w-full rounded-full bg-white/[0.05] overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full rounded-full ${i < 3 ? "bg-[#2ef2c9]" : "bg-white/25"}`}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {tab === "monthly" && (
            <div className="space-y-3">
              {/* Visual 12-month bar chart */}
              {data.monthly.length > 0 && (
                <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-4">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="font-display text-xs font-extrabold uppercase tracking-wider text-[#b5b4c2]">
                      {lang === "pl" ? "Rytm roku (minuty miesięcznie)" : "Monthly listening minutes"}
                    </span>
                    {peakMonth && (
                      <span className="text-[11px] font-bold text-[#ff6b81] tabular-nums">
                        {lang === "pl" ? "Szczyt:" : "Peak:"} {peakMonth.month} ({fmtNum(peakMonth.minutes, lang)}&nbsp;min)
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-12 gap-1.5 sm:gap-2 items-end h-[112px] pt-2">
                    {data.monthly.map((m) => {
                      const heightPct = Math.max(8, Math.round((m.minutes / maxMonthMinutes) * 100));
                      const isPeak = peakMonth && m.month === peakMonth.month;
                      const shortMonth = m.month.slice(-2);
                      return (
                        <div key={m.month} className="flex flex-col items-center gap-1.5 h-full justify-end">
                          <div className="w-full flex-1 flex items-end">
                            <div
                              title={`${m.month}: ${fmtNum(m.minutes, lang)} min`}
                              style={{ height: `${heightPct}%` }}
                              className={`w-full rounded-t-md transition-all ${
                                isPeak ? "bg-[#ff1e42] shadow-[0_0_16px_rgba(255,30,66,0.45)]" : "bg-white/20 hover:bg-white/35"
                              }`}
                            />
                          </div>
                          <span
                            className={`font-display text-[10px] font-bold tabular-nums ${
                              isPeak ? "text-[#ff6b81]" : "text-[#8d8c9e]"
                            }`}
                          >
                            {shortMonth}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {data.monthly.map((m) => {
                const isPeak = peakMonth && m.month === peakMonth.month;
                return (
                  <div
                    key={m.month}
                    className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border transition-colors ${
                      isPeak
                        ? "bg-[#ff1e42]/10 border-[#ff1e42]/35"
                        : "bg-white/[0.04] border-white/[0.07]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-xs text-[#ff6b81] font-extrabold tabular-nums">
                          {m.month}
                        </span>
                        {isPeak && (
                          <span className="px-2 py-0.5 rounded-full bg-[#ff1e42] text-white font-display text-[10px] font-black uppercase">
                            {lang === "pl" ? "Szczyt" : "Peak"}
                          </span>
                        )}
                      </div>
                      <div className="font-bold text-sm truncate mt-0.5 text-white">{m.top_artist}</div>
                      <div className="text-xs text-[#9b9aad] truncate capitalize">
                        {lang === "pl" ? m.top_genre_pl : m.top_genre_en}
                      </div>
                    </div>
                    <div className="text-right text-xs shrink-0 tabular-nums">
                      <div className="font-extrabold text-white">{fmtNum(m.plays, lang)}x</div>
                      <div className="text-[#9b9aad]">{fmtNum(m.minutes, lang)}&nbsp;min</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
