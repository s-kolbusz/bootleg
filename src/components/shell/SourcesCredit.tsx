/**
 * Credit for the enrichment sources (spec W12 pt 4, terms in docs/audit/pomiar-zrodel.md):
 * MusicBrainz tags are CC BY-NC-SA, Last.fm asks for "powered by AudioScrobbler"
 * with a link. Shown in the footer and on the privacy page, never on the cards.
 */
import type { Dict } from "../../i18n";

const SOURCES = [
  { name: "MusicBrainz", href: "https://musicbrainz.org" },
  { name: "Wikidata", href: "https://www.wikidata.org" },
  { name: "Deezer", href: "https://www.deezer.com" },
  { name: "YouTube", href: "https://www.youtube.com" },
  { name: "powered by AudioScrobbler and Last.fm", href: "https://www.last.fm" },
];

export function SourcesCredit({ t, className = "" }: { t: Dict; className?: string }) {
  return (
    <p className={`text-[13px] leading-relaxed text-muted text-pretty ${className}`}>
      {t.enrich.sourcesLabel}{" "}
      {SOURCES.map((s, i) => (
        <span key={s.name}>
          <a href={s.href} target="_blank" rel="noopener noreferrer" className="link-quiet">
            {s.name}
          </a>
          {i < SOURCES.length - 1 ? ", " : "."}
        </span>
      ))}
    </p>
  );
}
