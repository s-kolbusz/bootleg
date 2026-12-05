import type { Lang } from "../../types/wrapped";
import { dict } from "../../i18n";
import { Segmented } from "./Segmented";

const OPTIONS = [
  { id: "pl", label: "PL", lang: "pl" },
  { id: "en", label: "EN", lang: "en" },
] as const;

export function LangSwitch({ lang, onChange }: { lang: Lang; onChange: (l: Lang) => void }) {
  return <Segmented size="sm" label={dict(lang).common.language} value={lang} onChange={onChange} options={OPTIONS} />;
}
