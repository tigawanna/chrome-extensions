import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { formatDistanceToNowStrict } from "date-fns";
import {
  Briefcase,
  Check,
  Copy,
  Download,
  ExternalLink,
  Pause,
  Play,
  Search,
  Trash2,
} from "lucide-react";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { listActiveJobs, softDeleteJob } from "@/db/jobs";
import { getCaptureEnabled, onCaptureEnabledChange, setCaptureEnabled } from "@/lib/settings";
import { countPending } from "@/sync";
import type { JobRecord } from "@/types/job";
import { cn } from "@repo/libs/utils";

function matchesQuery(job: JobRecord, query: string): boolean {
  if (!query) return true;
  const haystack = [job.title, job.company, job.location, job.workplaceType, job.descriptionText]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((term) => haystack.includes(term));
}

function downloadJson(jobs: JobRecord[]): void {
  const blob = new Blob([JSON.stringify(jobs, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `linkedin-jobs-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function useCaptureEnabled(): [boolean, (enabled: boolean) => void] {
  const [enabled, setEnabled] = useState(true);
  useEffect(() => {
    void getCaptureEnabled().then(setEnabled);
    return onCaptureEnabledChange(setEnabled);
  }, []);
  return [enabled, (next) => void setCaptureEnabled(next)];
}

export default function App() {
  const jobs = useLiveQuery(listActiveJobs, []);
  const pending = useLiveQuery(countPending, []);
  const [captureEnabled, setCaptureEnabledState] = useCaptureEnabled();
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = (jobs ?? []).filter((job) => matchesQuery(job, query));

  let content: ReactNode = null;
  if (jobs !== undefined) {
    content =
      filtered.length === 0 ? (
        <EmptyState hasJobs={jobs.length > 0} />
      ) : (
        <ul className="divide-y">
          {filtered.map((job) => (
            <JobRow
              key={job.id}
              job={job}
              expanded={expandedId === job.id}
              onToggle={() => setExpandedId(expandedId === job.id ? null : job.id)}
            />
          ))}
        </ul>
      );
  }

  return (
    <div className="flex h-[580px] w-[420px] flex-col">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <Briefcase className="size-4 text-brand" />
        <h1 className="text-sm font-semibold">Job Collector</h1>
        <span className="text-xs text-muted-foreground tabular-nums">
          {jobs?.length ?? 0} saved
        </span>
        <div className="ml-auto flex items-center gap-2">
          {pending !== undefined && pending > 0 && (
            <Badge variant="secondary" title="Changes waiting to be pushed once sync is set up">
              {pending} unsynced
            </Badge>
          )}
          <Button
            size="sm"
            variant={captureEnabled ? "outline" : "default"}
            onClick={() => setCaptureEnabledState(!captureEnabled)}
            title={captureEnabled ? "Stop saving jobs you open" : "Resume saving jobs you open"}
          >
            {captureEnabled ? <Pause /> : <Play />}
            {captureEnabled ? "Capturing" : "Paused"}
          </Button>
        </div>
      </header>

      <div className="relative border-b px-4 py-2">
        <Search className="pointer-events-none absolute top-1/2 left-6 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search title, company, location, description…"
          className="h-8 pl-8"
        />
      </div>

      <main className="flex-1 overflow-y-auto">{content}</main>

      <footer className="flex items-center justify-between border-t px-4 py-2">
        <span className="text-xs text-muted-foreground">Stored locally · sync not configured</span>
        <Button
          size="sm"
          variant="ghost"
          disabled={!jobs?.length}
          onClick={() => jobs && downloadJson(jobs)}
        >
          <Download />
          Export JSON
        </Button>
      </footer>
    </div>
  );
}

function EmptyState({ hasJobs }: { hasJobs: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 px-8 text-center">
      <p className="text-sm font-medium">{hasJobs ? "No matches" : "No jobs saved yet"}</p>
      <p className="text-xs text-muted-foreground">
        {hasJobs
          ? "Try a different search."
          : "Open any job on LinkedIn and it will be saved here automatically."}
      </p>
    </div>
  );
}

function JobRow({
  job,
  expanded,
  onToggle,
}: {
  job: JobRecord;
  expanded: boolean;
  onToggle: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const meta = [job.company, job.location].filter(Boolean).join(" · ");
  const chips = [job.workplaceType, job.employmentType, job.seniorityLevel, job.salary].filter(
    (c): c is string => !!c,
  );

  const copyDescription = async () => {
    const header = [job.title, meta, job.url].filter(Boolean).join("\n");
    await navigator.clipboard.writeText(`${header}\n\n${job.descriptionText}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <li className={cn(expanded && "bg-muted/40")}>
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/60"
      >
        {job.companyLogoUrl ? (
          <img
            src={job.companyLogoUrl}
            alt=""
            className="mt-0.5 size-8 shrink-0 rounded-md object-contain"
          />
        ) : (
          <div className="mt-0.5 size-8 shrink-0 rounded-md bg-muted" />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{job.title}</p>
          {meta && <p className="truncate text-xs text-muted-foreground">{meta}</p>}
        </div>
        <div className="shrink-0 text-right text-[11px] text-muted-foreground tabular-nums">
          <p>{formatDistanceToNowStrict(job.lastSeenAt, { addSuffix: true })}</p>
          {job.viewCount > 1 && <p>{job.viewCount} views</p>}
        </div>
      </button>

      {expanded && (
        <div className="space-y-3 px-4 pb-3">
          {chips.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {chips.map((chip) => (
                <Badge key={chip} variant="outline">
                  {chip}
                </Badge>
              ))}
            </div>
          )}
          <p className="max-h-56 overflow-y-auto rounded-md border bg-background p-3 text-xs leading-relaxed whitespace-pre-line">
            {job.descriptionText}
          </p>
          <div className="flex items-center gap-1">
            <Button size="sm" variant="outline" asChild>
              <a href={job.url} target="_blank" rel="noreferrer">
                <ExternalLink />
                Open
              </a>
            </Button>
            <Button size="sm" variant="outline" onClick={copyDescription}>
              {copied ? <Check /> : <Copy />}
              {copied ? "Copied" : "Copy"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto text-destructive hover:text-destructive"
              onClick={() => void softDeleteJob(job.id)}
            >
              <Trash2 />
              Delete
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
