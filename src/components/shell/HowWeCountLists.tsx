import { CheckCircle, Ruler } from "@phosphor-icons/react";
import type { Dict } from "../../i18n";

/** "Counted exactly" and "Estimated": shown in stats and on the privacy page. */
export function HowWeCountLists({ t, stacked }: { t: Dict; stacked?: boolean }) {
  const groups = [
    { icon: CheckCircle, title: t.stats.how.exactTitle, items: t.stats.how.exact },
    { icon: Ruler, title: t.stats.how.estimateTitle, items: t.stats.how.estimate },
  ];
  return (
    <div className={`grid gap-4 ${stacked ? "" : "md:grid-cols-2"}`}>
      {groups.map(({ icon: I, title, items }) => (
        <div key={title} className="rounded-ui-l p-5 bg-raised shadow-[inset_0_0_0_1px_var(--color-line)]">
          <p className="flex items-center gap-2 font-display font-bold text-[17px]">
            <I size={20} aria-hidden="true" />
            {title}
          </p>
          <ul className="mt-3 flex flex-col gap-2.5 text-[15px] leading-snug text-muted list-disc pl-5 marker:text-white/30 text-pretty">
            {items.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
