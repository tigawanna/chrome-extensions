import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Briefcase,
  CircleCheck,
  Circle,
  Download,
  ExternalLink,
  Search,
  Settings2,
  Trash2,
  Upload,
} from "lucide-react";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { compactAge, formatDateTime, isWithin, ONE_DAY_MS, postedTone } from "@/lib/format";
import { parseImport, sortByPostedDesc, toCsv, toExportPayload } from "@/lib/jobs";
import { send } from "@/lib/messages";
import {
  BOARD_KEY,
  DEFAULT_SETTINGS,
  JOBS_KEY,
  onStorageKeyChange,
  SETTINGS_KEY,
  updateSettings,
  withDefaultSettings,
} from "@/lib/storage";
import { cn } from "@repo/libs/utils";
import type { BoardCache, Settings, TrackedJob, TrackedJobs } from "@/types/job";

const BOARD_PAGE_URL = "https://careers.scalearmy.com/careers/";

type View = "all" | "new" | "todo" | "applied";
type SortKey = "posted" | "seen";

const VIEWS: { id: View; label: string; title: string }[] = [
  { id: "all", label: "All", title: "Every job you've seen" },
  { id: "new", label: "New", title: "First seen in the last 24 hours" },
  { id: "todo", label: "Not applied", title: "Still listed and not applied to" },
  { id: "applied", label: "Applied", title: "Jobs you marked as applied" },
];

function useStorageValue<T>(key: string, map: (value: T | undefined) => T): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);
  useEffect(() => {
    void chrome.storage.local
      .get(key)
      .then((stored) => setValue(map(stored[key] as T | undefined)));
    return onStorageKeyChange<T>(key, (next) => setValue(map(next)));
  }, [key]);
  return value;
}

function matchesView(job: TrackedJob, view: View): boolean {
  switch (view) {
    case "all":
      return true;
    case "new":
      return isWithin(job.firstSeenAt, ONE_DAY_MS);
    case "todo":
      return job.appliedAt === null && job.removedAt === null;
    case "applied":
      return job.appliedAt !== null;
  }
}

function matchesQuery(job: TrackedJob, query: string): boolean {
  if (!query) return true;
  const haystack = [job.title, job.department, job.team, job.compensation, job.location]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((term) => haystack.includes(term));
}

function download(filename: string, type: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const today = () => new Date().toISOString().slice(0, 10);

function departmentClass({ tracked, active }: { tracked: boolean; active: boolean }): string {
  if (tracked) return "border-brand bg-brand text-primary-foreground";
  if (active) return "text-foreground hover:bg-accent";
  return "text-muted-foreground opacity-60 hover:opacity-100";
}

export default function App() {
  const jobs = useStorageValue<TrackedJobs>(JOBS_KEY, (v) => v ?? {});
  const board = useStorageValue<BoardCache | null>(BOARD_KEY, (v) => v ?? null);
  const settings =
    useStorageValue<Settings>(SETTINGS_KEY, (v) => withDefaultSettings(v)) ?? DEFAULT_SETTINGS;
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>("all");
  const [sortKey, setSortKey] = useState<SortKey>("posted");
  const [showSettings, setShowSettings] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const all = Object.values(jobs ?? {});
  const filtered = all
    .filter((job) => matchesView(job, view) && matchesQuery(job, query))
    .sort(sortKey === "posted" ? sortByPostedDesc : (a, b) => b.firstSeenAt - a.firstSeenAt);
  const exportable = [...all].sort(sortByPostedDesc);

  let content: ReactNode = null;
  if (jobs !== undefined) {
    content =
      filtered.length === 0 ? (
        <EmptyState hasJobs={all.length > 0} />
      ) : (
        <ul className="divide-y">
          {filtered.map((job) => (
            <JobRow key={job.id} job={job} />
          ))}
        </ul>
      );
  }

  const flash = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice(null), 4000);
  };

  const importFile = async (file: File) => {
    try {
      const parsed = parseImport(await file.text());
      const { added, merged } = await send({ type: "IMPORT_JOBS", jobs: parsed });
      flash(`Imported ${added} new, merged ${merged} existing`);
    } catch (error) {
      flash(`Import failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  return (
    <div className="flex h-[580px] w-[420px] flex-col">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <Briefcase className="size-4 text-brand" />
        <h1 className="text-sm font-semibold">Scale Army Tracker</h1>
        <span className="text-xs text-muted-foreground tabular-nums">{all.length} tracked</span>
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" variant="outline" asChild>
            <a href={BOARD_PAGE_URL} target="_blank" rel="noreferrer">
              <ExternalLink />
              Board
            </a>
          </Button>
          <Button
            size="icon-sm"
            variant={showSettings ? "secondary" : "ghost"}
            onClick={() => setShowSettings(!showSettings)}
            title="Settings"
          >
            <Settings2 />
          </Button>
        </div>
      </header>

      {showSettings && <SettingsPanel settings={settings} board={board ?? null} />}

      <div className="space-y-2 border-b px-4 py-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, department, salary…"
            className="h-8 pl-8"
          />
        </div>
        <div className="flex items-center gap-1">
          {VIEWS.map((v) => (
            <Button
              key={v.id}
              size="sm"
              variant={view === v.id ? "secondary" : "ghost"}
              className="h-7 px-2 text-xs"
              title={v.title}
              onClick={() => setView(v.id)}
            >
              {v.label}
            </Button>
          ))}
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="ml-auto h-7 rounded-md border bg-transparent px-1.5 text-xs dark:bg-input/30"
            title="Sort order"
          >
            <option value="posted">Newest posted</option>
            <option value="seen">Newest seen</option>
          </select>
        </div>
      </div>

      <main className="flex-1 overflow-y-auto">{content}</main>

      <footer className="flex items-center gap-1 border-t px-2 py-2">
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void importFile(file);
          }}
        />
        <Button size="sm" variant="ghost" onClick={() => fileInput.current?.click()}>
          <Upload />
          Import
        </Button>
        {notice ? (
          <span className="flex-1 truncate px-1 text-xs text-muted-foreground" title={notice}>
            {notice}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        <Button
          size="sm"
          variant="ghost"
          disabled={!all.length}
          onClick={() =>
            download(
              `scalearmy-jobs-${today()}.json`,
              "application/json",
              JSON.stringify(toExportPayload(exportable), null, 2),
            )
          }
        >
          <Download />
          JSON
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!all.length}
          onClick={() => download(`scalearmy-jobs-${today()}.csv`, "text/csv", toCsv(exportable))}
        >
          <Download />
          CSV
        </Button>
      </footer>
    </div>
  );
}

function SettingsPanel({ settings, board }: { settings: Settings; board: BoardCache | null }) {
  const departments = Array.from(
    new Set(
      Object.values(board?.jobs ?? {})
        .map((j) => j.department)
        .filter((d): d is string => !!d),
    ),
  ).sort();
  const tracked = settings.trackedDepartments;

  const toggleDepartment = (department: string) => {
    const next = tracked.includes(department)
      ? tracked.filter((d) => d !== department)
      : [...tracked, department];
    void updateSettings({ trackedDepartments: next });
  };

  return (
    <section className="space-y-3 border-b bg-muted/40 px-4 py-3">
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between">
          <p className="text-xs font-medium">Departments to track</p>
          {tracked.length > 0 && (
            <button
              type="button"
              className="text-xs text-muted-foreground hover:text-foreground"
              onClick={() => void updateSettings({ trackedDepartments: [] })}
            >
              Track all
            </button>
          )}
        </div>
        {departments.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Open the careers page once to load departments.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {departments.map((department) => {
              const active = tracked.length === 0 || tracked.includes(department);
              return (
                <button
                  key={department}
                  type="button"
                  onClick={() => toggleDepartment(department)}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-xs transition-colors",
                    departmentClass({ tracked: tracked.includes(department), active }),
                  )}
                >
                  {department}
                </button>
              );
            })}
          </div>
        )}
        <p className="text-[11px] text-muted-foreground">
          {tracked.length === 0
            ? "All departments are tracked. Pick some to ignore the rest on the page."
            : "Jobs in other departments are left untouched on the page."}
        </p>
      </div>
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={settings.sortByPosted}
          onChange={(e) => void updateSettings({ sortByPosted: e.target.checked })}
        />
        Sort jobs on the page by newest posted
      </label>
    </section>
  );
}

function EmptyState({ hasJobs }: { hasJobs: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 px-8 text-center">
      <p className="text-sm font-medium">{hasJobs ? "No matches" : "No jobs tracked yet"}</p>
      <p className="text-xs text-muted-foreground">
        {hasJobs
          ? "Try a different search or filter."
          : "Open the Scale Army careers page and expand a department. Jobs are recorded as they scroll into view."}
      </p>
    </div>
  );
}

const TONE_CLASSES = {
  fresh: "border-green-500/40 bg-green-500/10 text-green-700 dark:text-green-400",
  recent: "",
  old: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
} as const;

function JobRow({ job }: { job: TrackedJob }) {
  const meta = [job.department, job.compensation].filter(Boolean).join(" · ");
  const applied = job.appliedAt !== null;
  const isNew = isWithin(job.firstSeenAt, ONE_DAY_MS);

  return (
    <li
      className={cn(
        "group flex items-start gap-2 px-4 py-2.5 hover:bg-muted/60",
        applied && "opacity-70",
      )}
    >
      <Button
        size="icon-sm"
        variant="ghost"
        className={cn("-ml-2 shrink-0", applied ? "text-brand" : "text-muted-foreground")}
        title={
          applied ? `Applied ${formatDateTime(job.appliedAt)} · click to undo` : "Mark as applied"
        }
        onClick={() =>
          void send({ type: "SET_APPLIED", id: job.id, applied: !applied, listing: null })
        }
      >
        {applied ? <CircleCheck /> : <Circle />}
      </Button>

      <div className="min-w-0 flex-1">
        <a
          href={job.url}
          target="_blank"
          rel="noreferrer"
          className={cn(
            "block truncate text-sm font-medium hover:underline",
            job.removedAt && "line-through",
          )}
          title={job.title}
        >
          {job.title}
        </a>
        {meta && <p className="truncate text-xs text-muted-foreground">{meta}</p>}
        <div className="mt-1 flex flex-wrap gap-1">
          {isNew && <Badge variant="success">New</Badge>}
          {job.postedAt && (
            <Badge
              variant="outline"
              className={TONE_CLASSES[postedTone(job.postedAt)]}
              title={`Posted ${formatDateTime(job.postedAt)}`}
            >
              Posted {compactAge(job.postedAt)}
            </Badge>
          )}
          <Badge
            variant="outline"
            title={`First seen ${formatDateTime(job.firstSeenAt)} · last seen ${formatDateTime(job.lastSeenAt)}`}
          >
            Seen {compactAge(job.firstSeenAt)}
          </Badge>
          {job.openedAt && (
            <Badge variant="outline" title={`Opened ${formatDateTime(job.openedAt)}`}>
              Opened
            </Badge>
          )}
          {applied && (
            <Badge variant="default" title={formatDateTime(job.appliedAt)}>
              Applied {compactAge(job.appliedAt!)}
            </Badge>
          )}
          {job.removedAt && (
            <Badge
              variant="secondary"
              title={`No longer listed since ${formatDateTime(job.removedAt)}`}
            >
              Closed
            </Badge>
          )}
        </div>
      </div>

      <Button
        size="icon-sm"
        variant="ghost"
        className="shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive"
        title="Forget this job"
        onClick={() => void send({ type: "DELETE_JOB", id: job.id })}
      >
        <Trash2 />
      </Button>
    </li>
  );
}
