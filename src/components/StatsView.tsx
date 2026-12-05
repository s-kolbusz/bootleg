import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CheckCircle, Disc, MagnifyingGlass, Repeat, Ruler, X } from "@phosphor-icons/react";
import { dict, type Dict } from "../i18n";
import { formatMicrogenreLabel } from "../lib/i18n";
import type { Lang, WrappedDataset } from "../types/wrapped";
import { FullView } from "./shell/FullView";
import { BarChart, type Bar } from "./stats/BarChart";

type TabId = "artists" | "tracks" | "genres";

interface Props {
  open: boolean;
  onClose: () => void;
  data: WrappedDataset;
  lang: Lang;
}

export function StatsView({ open, onClose, data, lang }: Props) {
  const t = dict(lang);
  const year = data.meta.year;
  const o = data.overview;

  const months = useMemo<Bar[]>(() => {
    const short = new Intl.DateTimeFormat(t.locale, { month: "short" });
    const long = new Intl.DateTimeFormat(t.locale, { month: "long", year: "numeric" });
    return data.monthly.map((m) => {
      const [y, mo] = m.month.split("-").map(Number);
      const d = new Date(y, (mo || 1) - 1, 1);
      return { key: m.month, tick: short.format(d).replace(".", ""), label: long.format(d), value: m.plays };
    });
  }, [data.monthly, t.locale]);

  const hours = useMemo<Bar[]>(
    () =>
      Array.from({ length: 24 }, (_, h) => ({
        key: String(h),
        tick: h % 6 === 0 ? String(h).padStart(2, "0") : "",
        label: t.stats.hourLabel(h),
        value: data.chronobiology.by_hour[String(h).padStart(2, "0")] ?? data.chronobiology.by_hour[String(h)] ?? 0,
      })),
    [data.chronobiology.by_hour, t]
  );

  const weekdays = useMemo<Bar[]>(
    () =>
      data.chronobiology.by_weekday.map((d) => {
        const name = lang === "pl" ? d.day_pl : d.day_en;
        return { key: d.day_en, tick: name, label: name, value: d.plays };
      }),
    [data.chronobiology.by_weekday, lang]
  );

  const kpis = [
    { v: o.listened_minutes, l: t.stats.kpiMinutes, est: true },
    { v: o.valid_plays, l: t.stats.kpiPlays },
    { v: o.unique_artists, l: t.stats.kpiArtists },
    { v: o.active_days, l: t.stats.kpiDays },
  ];

  return (
    <FullView id="stats-view" open={open} onClose={onClose} title={t.stats.title} eyebrow={String(year)} closeLabel={t.stats.close}>
      {/* KPIs */}
      <section aria-label={t.stats.title}>
        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-7">
          {kpis.map((k) => (
            <div key={k.l} className="flex flex-col-reverse justify-end">
              <dt className="mt-1.5 text-[14px] text-muted">
                {k.l}
                {k.est && (
                  <button
                    type="button"
                    onClick={() => document.getElementById("how-we-count")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                    className="ml-1.5 align-[1px] px-2 py-0.5 rounded-full text-[11px] font-semibold text-ink/85 shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:text-ink cursor-pointer"
                  >
                    {t.stats.estimate}
                  </button>
                )}
              </dt>
              <dd className="font-display font-bold text-[40px] sm:text-[52px] leading-none tracking-[-0.03em]">{t.num(Math.round(k.v))}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Charts */}
      <section className="mt-10 grid gap-4 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <BarChart t={t} title={t.stats.monthly} bars={months} height={180} />
        </div>
        <BarChart t={t} title={t.stats.hours} bars={hours} />
        <BarChart t={t} title={t.stats.weekdays} bars={weekdays} />
      </section>

      <Rankings t={t} lang={lang} data={data} />

      <HowWeCount t={t} data={data} />
    </FullView>
  );
}

/* ---------------- Rankings ---------------- */

function Avatar({ src, name, shape, size }: { src: string | null | undefined; name: string; shape: "round" | "square"; size: number }) {
  const [broken, setBroken] = useState(false);
  const r = shape === "round" ? "rounded-full" : "rounded-[10px]";
  if (src && !broken) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => setBroken(true)}
        className={`${r} object-cover bg-white/10 shrink-0`}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${r} shrink-0 grid place-items-center bg-white/[0.08] text-muted font-display font-bold`}
      style={{ width: size, height: size, fontSize: size * 0.32 }}
    >
      {shape === "square" ? <Disc size={size * 0.45} /> : name.slice(0, 2).toUpperCase()}
    </span>
  );
}

interface Row {
  key: string;
  rank: number;
  name: string;
  sub: string;
  image?: string | null;
  shape?: "round" | "square";
  plays: number;
  meta: string;
}

function RankRow({ t, row, max }: { t: Dict; row: Row; max: number }) {
  const big = row.rank <= 3;
  const share = Math.max(2, (row.plays / max) * 100);
  return (
    <li
      className={`grid items-center gap-x-3.5 sm:gap-x-4 ${
        big
          ? "grid-cols-[34px_auto_minmax(0,1fr)_auto] px-3 sm:px-4 py-3.5 rounded-ui-m bg-raised shadow-[inset_0_0_0_1px_var(--color-line)]"
          : "grid-cols-[34px_auto_minmax(0,1fr)_auto] px-3 sm:px-4 py-2.5"
      }`}
    >
      <span className={`font-display font-bold tnum text-right ${big ? "text-[24px]" : "text-[16px] text-muted"}`}>{row.rank}</span>
      {row.shape ? <Avatar src={row.image} name={row.name} shape={row.shape} size={big ? 56 : 40} /> : <span />}
      <span className="min-w-0">
        <span className={`block truncate font-semibold ${big ? "text-[17px] font-display font-bold" : "text-[15px]"}`}>{row.name}</span>
        {row.sub && <span className="block truncate text-[13px] text-muted">{row.sub}</span>}
        <span className="mt-1.5 block h-1 rounded-full bg-white/[0.06] overflow-hidden" title={t.stats.shareOfTop}>
          <span className={`block h-full rounded-full ${big ? "bg-ink" : "bg-[#6c6b77]"}`} style={{ width: `${share}%` }} />
        </span>
      </span>
      <span className="text-right tnum shrink-0">
        <span className={`block font-semibold ${big ? "text-[15px]" : "text-[14px]"}`}>{t.stats.plays(row.plays)}</span>
        <span className="block text-[12px] text-muted">{row.meta}</span>
      </span>
    </li>
  );
}

function Rankings({ t, lang, data }: { t: Dict; lang: Lang; data: WrappedDataset }) {
  const [tab, setTab] = useState<TabId>("artists");
  const [query, setQuery] = useState("");
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({ artists: null, tracks: null, genres: null });
  const q = query.trim().toLowerCase();

  const rows = useMemo<Row[]>(() => {
    if (tab === "artists") {
      return data.top_artists.map((a, i) => ({
        key: a.name,
        rank: a.rank ?? i + 1,
        name: a.name,
        sub: lang === "pl" ? a.primary_genre_pl : a.primary_genre_en,
        image: a.image,
        shape: "round" as const,
        plays: a.plays,
        meta: t.stats.hoursValue(a.hours),
      }));
    }
    if (tab === "tracks") {
      return data.top_tracks.map((tr, i) => ({
        key: `${tr.artist}-${tr.title}`,
        rank: tr.rank ?? i + 1,
        name: tr.title,
        sub: tr.artist,
        image: tr.cover,
        shape: "square" as const,
        plays: tr.plays,
        meta: t.stats.minutesValue(Math.round(tr.minutes)),
      }));
    }
    return data.microgenres.map((g, i) => ({
      key: g.id,
      rank: i + 1,
      name: formatMicrogenreLabel(lang === "pl" ? g.label_pl : g.label_en),
      sub: g.top_artists.map((x) => x.name).join(", "),
      plays: g.plays,
      meta: t.stats.tracksValue(g.tracks),
    }));
  }, [tab, data, lang, t]);

  const filtered = q ? rows.filter((r) => r.name.toLowerCase().includes(q) || r.sub.toLowerCase().includes(q)) : rows;
  const max = Math.max(1, rows[0]?.plays ?? 1);

  const tabs: { id: TabId; label: string }[] = [
    { id: "artists", label: t.stats.tabArtists(data.top_artists.length) },
    { id: "tracks", label: t.stats.tabTracks(data.top_tracks.length) },
    { id: "genres", label: t.stats.tabGenres(data.microgenres.length) },
  ];
  const placeholder = tab === "artists" ? t.stats.searchArtists : tab === "tracks" ? t.stats.searchTracks : t.stats.searchGenres;

  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = tabs.findIndex((x) => x.id === tab);
    const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length].id;
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const loops = data.obsessions.detected_loops ?? [];

  return (
    <section className="mt-14" aria-labelledby="rankings-title">
      <h3 id="rankings-title" className="font-display font-bold text-[24px] tracking-[-0.01em]">
        {t.stats.rankings}
      </h3>

      <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div role="tablist" aria-label={t.stats.rankings} className="seg self-start" onKeyDown={onTabKey}>
          {tabs.map((x) => (
            <button
              key={x.id}
              ref={(el) => {
                tabRefs.current[x.id] = el;
              }}
              type="button"
              role="tab"
              id={`stats-tab-${x.id}`}
              aria-selected={tab === x.id}
              aria-controls="stats-tabpanel"
              tabIndex={tab === x.id ? 0 : -1}
              onClick={() => setTab(x.id)}
              className="!min-h-[44px]"
            >
              {x.label}
            </button>
          ))}
        </div>
        <div className="relative flex-1 sm:max-w-[360px] sm:ml-auto">
          <MagnifyingGlass size={18} aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            className="field !pl-10 !pr-11 !rounded-full"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={t.stats.clearSearch}
              className="absolute right-0 top-0 w-11 h-11 grid place-items-center text-muted hover:text-ink cursor-pointer"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {q ? t.stats.results(filtered.length) : ""}
      </p>

      <div id="stats-tabpanel" role="tabpanel" aria-labelledby={`stats-tab-${tab}`} className="mt-5">
        {tab === "tracks" && !q && loops.length > 0 && (
          <div className="mb-4 rounded-ui-m p-4 bg-white/[0.04] shadow-[inset_0_0_0_1px_var(--color-line)]">
            <p className="flex items-center gap-2 font-display font-bold text-[15px]">
              <Repeat size={18} aria-hidden="true" />
              {t.stats.loopsTitle}
            </p>
            <p className="mt-1 text-[13px] text-muted">
              {t.stats.loopsBody(data.obsessions.detected_loop_sessions ?? loops.length, data.obsessions.detected_loop_extra_plays ?? 0)}
            </p>
            <ul className="mt-2.5 flex flex-col">
              {loops.slice(0, 5).map((lp) => (
                <li key={`${lp.artist}-${lp.title}-${lp.date}`} className="flex items-center justify-between gap-3 py-1.5 border-t border-line text-[14px]">
                  <span className="truncate">
                    {lp.title} <span className="text-muted">· {lp.artist}</span>
                  </span>
                  <span className="shrink-0 tnum font-semibold">~{t.stats.plays(lp.estimated_plays)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {filtered.length === 0 ? (
          <p className="py-12 text-center text-[15px] text-muted">{t.stats.noResults(query.trim())}</p>
        ) : (
          <ol className="flex flex-col gap-1">
            {filtered.map((r) => (
              <RankRow key={r.key} t={t} row={r} max={max} />
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

/* ---------------- How we count ---------------- */

function HowWeCount({ t, data }: { t: Dict; data: WrappedDataset }) {
  const o = data.overview;
  return (
    <section id="how-we-count" className="mt-14 scroll-mt-24" aria-labelledby="how-title">
      <h3 id="how-title" className="font-display font-bold text-[24px] tracking-[-0.01em]">
        {t.stats.how.title}
      </h3>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-ui-l p-5 bg-raised shadow-[inset_0_0_0_1px_var(--color-line)]">
          <p className="flex items-center gap-2 font-display font-bold text-[17px]">
            <CheckCircle size={20} aria-hidden="true" />
            {t.stats.how.exactTitle}
          </p>
          <ul className="mt-3 flex flex-col gap-2.5 text-[15px] leading-snug text-muted list-disc pl-5 marker:text-white/30">
            {t.stats.how.exact.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-ui-l p-5 bg-raised shadow-[inset_0_0_0_1px_var(--color-line)]">
          <p className="flex items-center gap-2 font-display font-bold text-[17px]">
            <Ruler size={20} aria-hidden="true" />
            {t.stats.how.estimateTitle}
          </p>
          <ul className="mt-3 flex flex-col gap-2.5 text-[15px] leading-snug text-muted list-disc pl-5 marker:text-white/30">
            {t.stats.how.estimate.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-4 text-[14px] text-muted">
        {t.stats.how.sources(t.num(o.ytm_plays ?? o.valid_plays), t.num(o.yt_music_plays ?? 0))}
      </p>
    </section>
  );
}
