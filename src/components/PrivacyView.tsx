import type { ReactNode } from "react";
import { SourcesCredit } from "./shell/SourcesCredit";
import {
  Books,
  CloudSlash,
  Database,
  FileMagnifyingGlass,
  HardDrives,
  ImageSquare,
  LinkSimple,
  Ruler,
  Scales,
  Trash,
  UserCircle,
  type Icon,
} from "@phosphor-icons/react";
import { BRAND } from "../config/brand";
import { dict } from "../i18n";
import type { Lang } from "../types/wrapped";
import { FullView } from "./shell/FullView";
import { HowWeCountLists } from "./shell/HowWeCountLists";
import { SwitchRow } from "./shell/Switch";

interface Props {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  online: boolean;
  coversEnabled: boolean;
  onCovers: (v: boolean) => void;
  /** A result of the user's own is saved in this browser. */
  hasSaved: boolean;
  onDelete: () => void;
}

function Bullets({ items }: { items: readonly string[] }) {
  return (
    <ul className="mt-3 flex flex-col gap-2.5 list-disc pl-5 marker:text-white/30 text-[15px] leading-relaxed text-ink/85 text-pretty">
      {items.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  );
}

function Section({ id, icon: I, title, children }: { id: string; icon: Icon; title: string; children: ReactNode }) {
  return (
    <section id={`privacy-${id}`} aria-labelledby={`privacy-${id}-title`} className="scroll-mt-24 pt-8 mt-8 border-t border-line first:mt-0 first:pt-0 first:border-t-0">
      <h3 id={`privacy-${id}-title`} className="flex items-start gap-3 font-display font-bold text-[20px] leading-snug tracking-[-0.01em] text-balance">
        <I size={22} aria-hidden="true" className="shrink-0 mt-[3px] text-muted" />
        {title}
      </h3>
      <div className="sm:pl-[34px]">{children}</div>
    </section>
  );
}

const para = "mt-3 text-[15px] leading-relaxed text-ink/85 text-pretty";

/** Privacy and information page: a full-screen view, opened by the #privacy hash. */
export function PrivacyView(p: Props) {
  const t = dict(p.lang);
  const s = t.privacy;
  const toc: { id: string; title: string }[] = [
    { id: "who", title: s.who.t },
    { id: "file", title: s.file.t },
    { id: "covers", title: s.covers.t },
    { id: "sources", title: s.sources.t },
    { id: "stored", title: s.stored.t },
    { id: "link", title: s.link.t },
    { id: "none", title: s.none.t },
    { id: "host", title: s.host.t },
    { id: "estimates", title: s.estimates.t },
    { id: "independent", title: s.independent.t },
  ];

  return (
    <FullView id="privacy-view" open={p.open} onClose={p.onClose} title={s.title} closeLabel={s.close}>
      <div className="grid gap-10 lg:grid-cols-[240px_minmax(0,680px)] lg:gap-16 lg:justify-center items-start">
        <nav aria-label={s.contents} className="hidden lg:block sticky top-24">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted mb-2">{s.contents}</p>
          <ul className="flex flex-col">
            {toc.map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  className="press w-full min-h-[44px] py-1 text-left text-[14px] leading-snug font-semibold text-muted hover:text-ink rounded-ui-s"
                  onClick={() => document.getElementById(`privacy-${x.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                >
                  {x.title}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 max-w-[680px]">
          <p className="text-[17px] sm:text-[19px] leading-relaxed text-pretty">{s.intro}</p>

          <div className="mt-10">
            <Section id="who" icon={UserCircle} title={s.who.t}>
              <p className={para}>{s.who.body}</p>
              {BRAND.contactEmail && (
                <p className={para}>
                  {s.who.contact}{" "}
                  <a className="link-quiet font-semibold" href={`mailto:${BRAND.contactEmail}`}>
                    {BRAND.contactEmail}
                  </a>
                </p>
              )}
            </Section>

            <Section id="file" icon={FileMagnifyingGlass} title={s.file.t}>
              <Bullets items={s.file.items} />
            </Section>

            <Section id="covers" icon={ImageSquare} title={s.covers.t}>
              <Bullets items={s.covers.items} />
              <div className="mt-4 rounded-ui-m px-4 py-2 bg-white/[0.04] shadow-[inset_0_0_0_1px_var(--color-line)]">
                <SwitchRow
                  checked={p.coversEnabled && p.online}
                  onChange={p.onCovers}
                  disabled={!p.online}
                  label={t.setup.covers}
                  help={p.online ? s.covers.switchHelp : t.setup.coversOffline}
                />
              </div>
            </Section>

            <Section id="sources" icon={Books} title={s.sources.t}>
              <Bullets items={s.sources.items} />
              <SourcesCredit t={t} className="mt-3" />
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                <a className="link-quiet" href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">
                  {s.sources.ytTerms}
                </a>
                {" · "}
                <a className="link-quiet" href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
                  {s.sources.googlePrivacy}
                </a>
              </p>
            </Section>

            <Section id="stored" icon={Database} title={s.stored.t}>
              <Bullets items={s.stored.items} />
              <p className={para}>{s.stored.deleteBody}</p>
              {p.hasSaved ? (
                <button type="button" className="btn btn-quiet btn-danger mt-4" onClick={p.onDelete}>
                  <Trash size={20} aria-hidden="true" />
                  <span>{t.more.clear}</span>
                </button>
              ) : (
                <p className="mt-3 text-[14px] text-muted">{s.stored.nothingSaved}</p>
              )}
            </Section>

            <Section id="link" icon={LinkSimple} title={s.link.t}>
              <Bullets items={s.link.items} />
            </Section>

            <Section id="none" icon={CloudSlash} title={s.none.t}>
              <Bullets items={s.none.items} />
            </Section>

            <Section id="host" icon={HardDrives} title={s.host.t}>
              <p className={para}>{s.host.body}</p>
            </Section>

            <Section id="estimates" icon={Ruler} title={s.estimates.t}>
              <p className={para}>{s.estimates.body}</p>
              <div className="mt-4">
                <HowWeCountLists t={t} stacked />
              </div>
            </Section>

            <Section id="independent" icon={Scales} title={s.independent.t}>
              <p className={para}>{s.independent.body}</p>
            </Section>
          </div>
        </div>
      </div>
    </FullView>
  );
}
