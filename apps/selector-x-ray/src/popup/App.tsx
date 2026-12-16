import { useEffect, useState } from "react";
import {
  Check,
  ClipboardCopy,
  Crosshair,
  ExternalLink,
  Layers,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { ScrollArea } from "@repo/ui/components/scroll-area";
import { copyToClipboard } from "@repo/libs/clipboard";
import { formatRelativeTime } from "@repo/libs/format";
import { cn } from "@repo/libs/utils";
import {
  clearHistory,
  getFormat,
  getHistory,
  onFormatChange,
  onHistoryChange,
  setFormat,
} from "@tigawanna/picker";
import type { OutputFormat, PickMode, PickRecord } from "@tigawanna/picker";
import { START_PICKING } from "../lib/messages";

const FORMATS: { value: OutputFormat; label: string; hint: string }[] = [
  { value: "selector", label: "Selector", hint: "The unique CSS selector only." },
  { value: "context", label: "+ Context", hint: "Selector, opening tag and text." },
  { value: "full", label: "Full", hint: "Adds key computed styles." },
];

function hintFor(format: OutputFormat): string {
  const match = FORMATS.find((item) => item.value === format);
  return match?.hint ?? "";
}

function Shortcut({ keys, muted }: { keys: string; muted?: boolean }) {
  if (!keys) return null;
  return (
    <kbd
      className={cn(
        "ml-1 rounded border px-1 font-mono text-[10px] font-normal",
        muted ? "border-border text-muted-foreground" : "border-primary-foreground/25 opacity-80",
      )}
    >
      {keys}
    </kbd>
  );
}

function ShortcutRow({ label, keys }: { label: string; keys: string }) {
  return (
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-muted-foreground">{label}</span>
      {keys ? (
        <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">
          {keys}
        </kbd>
      ) : (
        <span className="text-[10px] text-muted-foreground italic">not set</span>
      )}
    </div>
  );
}

function HistoryRow({
  record,
  copied,
  onCopy,
}: {
  record: PickRecord;
  copied: boolean;
  onCopy: (record: PickRecord) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onCopy(record)}
      className="group flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent"
    >
      <span className="mt-0.5 shrink-0">
        {copied ? (
          <Check className="size-3.5 text-brand" />
        ) : (
          <ClipboardCopy className="size-3.5 text-muted-foreground group-hover:text-foreground" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-mono text-xs">{record.selector}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <Badge variant="secondary" className="px-1 py-0 text-[9px]">
            {record.tag}
          </Badge>
          {record.format} · {formatRelativeTime(record.createdAt)}
        </span>
      </span>
    </button>
  );
}

export default function App() {
  const [format, setFormatState] = useState<OutputFormat>("context");
  const [history, setHistory] = useState<PickRecord[]>([]);
  const [shortcuts, setShortcuts] = useState({ single: "", multi: "" });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    void getFormat().then(setFormatState);
    void getHistory().then(setHistory);
    void chrome.commands.getAll().then((commands) => {
      const find = (name: string) =>
        commands.find((command) => command.name === name)?.shortcut ?? "";
      setShortcuts({ single: find("start-picking"), multi: find("start-multi-picking") });
    });
    const offFormat = onFormatChange((next) => {
      if (next) setFormatState(next);
    });
    const offHistory = onHistoryChange((next) => {
      if (next) setHistory(next);
    });
    return () => {
      offFormat();
      offHistory();
    };
  }, []);

  const handlePick = (mode: PickMode) => {
    void chrome.runtime.sendMessage({ type: START_PICKING, mode }).finally(() => window.close());
  };

  const handleFormat = (next: OutputFormat) => {
    setFormatState(next);
    void setFormat(next);
  };

  const handleCopy = async (record: PickRecord) => {
    const copied = await copyToClipboard(record.output);
    if (!copied) return;
    setCopiedId(record.id);
    window.setTimeout(() => setCopiedId(null), 1200);
  };

  const openShortcuts = () => {
    void chrome.tabs.create({ url: "chrome://extensions/shortcuts" }).catch(() => undefined);
  };

  return (
    <div className="flex w-[360px] flex-col">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <Crosshair className="size-4 text-brand" />
        <div className="leading-tight">
          <h1 className="text-sm font-semibold">Selector X-Ray</h1>
          <p className="text-[11px] text-muted-foreground">Copy any element</p>
        </div>
        <Badge variant="outline" className="ml-auto gap-1 text-[10px] text-muted-foreground">
          <ShieldCheck className="size-3" />
          no host access
        </Badge>
      </header>

      <div className="space-y-3 px-4 py-3">
        <div className="grid gap-2">
          <Button className="w-full justify-center gap-2" onClick={() => handlePick("single")}>
            <Crosshair className="size-4" />
            Pick element
            <Shortcut keys={shortcuts.single} />
          </Button>
          <Button
            variant="outline"
            className="w-full justify-center gap-2"
            onClick={() => handlePick("multi")}
          >
            <Layers className="size-4" />
            Multi-select
            <Shortcut keys={shortcuts.multi} muted />
          </Button>
        </div>

        <section>
          <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Copy format
          </p>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
            {FORMATS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => handleFormat(item.value)}
                className={cn(
                  "rounded-md px-2 py-1 text-xs transition-colors",
                  format === item.value
                    ? "bg-background font-medium shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">{hintFor(format)}</p>
        </section>

        <section>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Shortcuts
            </p>
            <button
              type="button"
              className="flex items-center gap-0.5 text-[10px] text-muted-foreground hover:text-foreground"
              onClick={openShortcuts}
            >
              Change
              <ExternalLink className="size-2.5" />
            </button>
          </div>
          <div className="space-y-1">
            <ShortcutRow label="Pick one" keys={shortcuts.single} />
            <ShortcutRow label="Multi-select" keys={shortcuts.multi} />
          </div>
          {shortcuts.multi ? null : (
            <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
              No key assigned - Chrome drops a suggested key when another shortcut already uses it.
              Set one on the shortcuts page, or press <Shortcut keys="Ctrl+Alt+E" muted /> while
              picking.
            </p>
          )}
        </section>
      </div>

      <section className="border-t">
        <div className="flex items-center justify-between px-4 pt-3 pb-1">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Recent
          </p>
          {history.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-1.5 text-[11px]"
              onClick={() => void clearHistory()}
            >
              <Trash2 className="size-3" />
              Clear
            </Button>
          ) : null}
        </div>
        <ScrollArea className="max-h-64">
          <div className="px-2 pb-3">
            {history.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                Nothing picked yet.
              </p>
            ) : (
              history.map((record) => (
                <HistoryRow
                  key={record.id}
                  record={record}
                  copied={copiedId === record.id}
                  onCopy={(item) => void handleCopy(item)}
                />
              ))
            )}
          </div>
        </ScrollArea>
      </section>

      <footer className="flex items-center gap-1 border-t px-4 py-2 text-[10px] text-muted-foreground">
        <ShieldCheck className="size-3" />
        No network · no host permissions
      </footer>
    </div>
  );
}
