import type { Icon } from "@phosphor-icons/react";
import { ShieldCheck, Trash, UploadSimple } from "@phosphor-icons/react";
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
  onNewFile: () => void;
  onClear: () => void;
}

function Row({ icon: I, label, onClick, href, tone }: { icon: Icon; label: string; onClick: () => void; href?: string; tone?: "danger" }) {
  const cls = `press w-[calc(100%+24px)] min-h-[52px] flex items-center gap-3.5 px-3 -mx-3 rounded-ui-s text-left text-[15px] leading-snug font-semibold hover:bg-white/5 ${
    tone === "danger" ? "text-danger" : "text-ink"
  }`;
  const body = (
    <>
      <I size={20} aria-hidden="true" className={`shrink-0 ${tone === "danger" ? "" : "text-muted"}`} />
      <span>{label}</span>
    </>
  );
  return href ? (
    <a href={href} onClick={onClick} className={cls}>
      {body}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

export function MoreSheet(p: Props) {
  const { t } = p;
  return (
    <Sheet id="more-sheet" open={p.open} onClose={p.onClose} title={t.more.title} closeLabel={t.common.close} width={400}>
      <nav aria-label={t.more.title} className="flex flex-col pt-1">
        <Row icon={UploadSimple} label={t.more.newFile} onClick={p.onNewFile} />
        <Row icon={ShieldCheck} label={t.privacy.linkLabel} href="#privacy" onClick={p.onClose} />
        {!p.isDemo && <Row icon={Trash} label={t.more.clear} onClick={p.onClear} tone="danger" />}
      </nav>
      <div className="mt-2 pt-3 border-t border-line">
        <SwitchRow checked={p.autoAdvance} onChange={p.onAutoAdvance} label={t.more.autoAdvance} />
      </div>
    </Sheet>
  );
}
