import type { Lang } from "../../types/wrapped";
import { dict } from "../../i18n";

export function LangSwitch({ lang, onChange }: { lang: Lang; onChange: (l: Lang) => void }) {
  const t = dict(lang);
  return (
    <div role="group" aria-label={t.common.language} className="seg">
      {(["pl", "en"] as const).map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={lang === code}
          onClick={() => onChange(code)}
          className="!min-h-[34px] !px-3 uppercase !text-[13px]"
        >
          {code}
        </button>
      ))}
    </div>
  );
}
