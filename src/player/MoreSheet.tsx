import type { Icon } from "@phosphor-icons/react";
import { ChartBar, Trash, UploadSimple, Users } from "@phosphor-icons/react";
import { Sheet } from "../components/shell/Sheet";
import { SwitchRow } from "../components/shell/Switch";
import type { Dict } from "../i18n";

interface Props {
  open: boolean;
  onClose: () => void;
  t: Dict;
  isDemo: boolean;
  autoAdvance: boolean;
  onAutoAdvance: (v: boolean) => void;
  onStats: () => void;
  onCompare: () => void;
  onNewFile: () => void;
  onClear: () => void;
}

function Row({ icon: I, label, onClick, tone }: { icon: Icon; label: string; onClick: () => void; tone?: "danger" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full min-h-[52px] flex items-center gap-3.5 px-3 -mx-3 rounded-ui-s text-left text-[15px] font-semibold cursor-pointer transition-colors hover:bg-white/5 ${
        tone === "danger" ? "text-[#ff8a9b]" : "text-ink"
      }`}
    >
      <I size={20} aria-hidden="true" className={tone === "danger" ? "" : "text-muted"} />
      <span>{label}</span>
    </button>
  );
}

export function MoreSheet(p: Props) {
  const { t } = p;
  return (
    <Sheet id="more-sheet" open={p.open} onClose={p.onClose} title={t.more.title} closeLabel={t.common.close} width={400}>
      <nav aria-label={t.more.title} className="flex flex-col pt-1">
        <Row icon={ChartBar} label={t.more.stats} onClick={p.onStats} />
        <Row icon={Users} label={t.more.compare} onClick={p.onCompare} />
        <Row icon={UploadSimple} label={t.more.newFile} onClick={p.onNewFile} />
        {!p.isDemo && <Row icon={Trash} label={t.more.clear} onClick={p.onClear} tone="danger" />}
      </nav>
      <div className="mt-2 pt-3 border-t border-line">
        <SwitchRow checked={p.autoAdvance} onChange={p.onAutoAdvance} label={t.more.autoAdvance} />
      </div>
    </Sheet>
  );
}
