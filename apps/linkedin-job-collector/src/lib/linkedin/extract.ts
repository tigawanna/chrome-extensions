import type { ExtractedJob } from "@/types/job";
import { canonicalJobUrl, getJobIdFromUrl } from "./jobUrl";

/*
 * LinkedIn ships several DOM generations at once (logged-in two-pane search,
 * logged-in full job page, logged-out guest page) and renames classes often,
 * so every field is a list of selectors tried in order, with a structural
 * fallback at the end.
 */

const DETAIL_SCOPES = [
  ".jobs-search__job-details--container",
  ".jobs-search__job-details",
  ".scaffold-layout__detail",
  ".job-view-layout",
  ".jobs-details",
  ".details-pane__content",
  "main",
];

const TITLE_SELECTORS = [
  ".job-details-jobs-unified-top-card__job-title h1",
  ".job-details-jobs-unified-top-card__job-title",
  ".jobs-unified-top-card__job-title",
  ".top-card-layout__title",
  ".topcard__title",
  "h1",
];

const COMPANY_LINK_SELECTORS = [
  ".job-details-jobs-unified-top-card__company-name a",
  ".jobs-unified-top-card__company-name a",
  "a.topcard__org-name-link",
  ".top-card-layout__second-subline a[href*='/company/']",
];

const COMPANY_TEXT_SELECTORS = [
  ".job-details-jobs-unified-top-card__company-name",
  ".jobs-unified-top-card__company-name",
  ".topcard__org-name-link",
  ".topcard__flavor",
];

const LOGO_SELECTORS = [
  ".job-details-jobs-unified-top-card__container--two-pane img",
  ".jobs-unified-top-card img",
  "img.top-card-layout__entity-image",
  "a[href*='/company/'] img",
];

const META_LINE_SELECTORS = [
  ".job-details-jobs-unified-top-card__tertiary-description-container",
  ".job-details-jobs-unified-top-card__primary-description-container",
  ".job-details-jobs-unified-top-card__primary-description",
  ".jobs-unified-top-card__subtitle-primary-grouping",
];

const INSIGHT_SELECTORS = [
  ".job-details-preferences-and-skills__pill",
  ".job-details-fit-level-preferences button",
  ".job-details-jobs-unified-top-card__job-insight",
  ".jobs-unified-top-card__job-insight",
];

const DESCRIPTION_SELECTORS = [
  "#job-details",
  ".jobs-description__content .jobs-box__html-content",
  ".jobs-description-content__text",
  ".jobs-box__html-content",
  ".jobs-description__content",
  ".show-more-less-html__markup",
  ".description__text",
];

const WORKPLACE_RE = /^(remote|hybrid|on-site|onsite)$/i;
const EMPLOYMENT_RE = /^(full-time|part-time|contract|temporary|internship|volunteer|other)$/i;
const SENIORITY_RE = /^(internship|entry level|associate|mid-senior level|director|executive)$/i;
const SALARY_RE = /[$€£₪¥₹]\s?\d|\d\s?[kK]?\s?\/\s?(yr|year|hr|hour|mo|month)\b/;
const POSTED_RE = /\bago\b|reposted|just now/i;
const APPLICANTS_RE = /applicant|clicked apply|people/i;
const META_NOISE_RE = /promoted|responses managed|actively (recruiting|reviewing)|easy apply/i;

function clean(value: string | null | undefined): string | null {
  const text = value?.replace(/\s+/g, " ").trim();
  return text ? text : null;
}

function visibleText(el: Element): string {
  return el instanceof HTMLElement ? el.innerText : (el.textContent ?? "");
}

function firstMatch<T extends Element = HTMLElement>(
  root: ParentNode,
  selectors: string[],
  accept: (el: T) => boolean = (el) => clean(visibleText(el)) !== null,
): T | null {
  for (const selector of selectors) {
    for (const el of root.querySelectorAll<T>(selector)) {
      if (accept(el)) return el;
    }
  }
  return null;
}

function findScope(doc: Document): ParentNode {
  for (const selector of DETAIL_SCOPES) {
    const el = doc.querySelector(selector);
    if (el && el.querySelector(DESCRIPTION_SELECTORS.join(","))) return el;
  }
  return doc.querySelector("main") ?? doc.body;
}

function absoluteUrl(href: string | null, base: string): string | null {
  if (!href) return null;
  try {
    const url = new URL(href, base);
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function findDescriptionElement(scope: ParentNode): HTMLElement | null {
  const direct = firstMatch(
    scope,
    DESCRIPTION_SELECTORS,
    (el) => (clean(visibleText(el))?.length ?? 0) > 40,
  );
  if (direct) return direct;

  const heading = Array.from(scope.querySelectorAll<HTMLElement>("h1, h2, h3")).find((h) =>
    /^about the job$/i.test(clean(h.textContent) ?? ""),
  );
  let container = heading?.parentElement ?? null;
  while (container && (clean(container.innerText)?.length ?? 0) < 200) {
    container = container.parentElement;
  }
  return container;
}

function descriptionTextOf(el: HTMLElement): string {
  return el.innerText
    .replace(/^\s*about the job\s*/i, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\s*(…\s*)?(show|see) (more|less)\s*$/i, "")
    .trim();
}

const KEPT_ATTRIBUTES = new Set(["href"]);

function sanitizedHtmlOf(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("script, style, button, svg, img, iframe").forEach((n) => n.remove());
  for (const node of [clone, ...clone.querySelectorAll("*")]) {
    for (const attr of Array.from(node.attributes)) {
      if (!KEPT_ATTRIBUTES.has(attr.name)) node.removeAttribute(attr.name);
    }
  }
  return clone.innerHTML
    .replace(/<!---->/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function textTokens(el: Element): string[] {
  return visibleText(el)
    .split(/\n|·/)
    .map((t) => clean(t))
    .filter((t): t is string => t !== null);
}

function uniq(values: string[]): string[] {
  return Array.from(new Set(values));
}

interface StructuredJob {
  title: string | null;
  company: string | null;
  companyUrl: string | null;
  companyLogoUrl: string | null;
  location: string | null;
  employmentType: string | null;
  postedAt: string | null;
  descriptionHtml: string | null;
}

/** Guest job pages embed schema.org JobPosting data. Only trust it when the page is canonical for this job, since it isn't updated on client-side navigation. */
function readStructuredData(doc: Document, jobId: string): StructuredJob | null {
  const canonical = doc.querySelector<HTMLLinkElement>("link[rel='canonical']")?.href ?? "";
  if (!canonical.includes(jobId)) return null;

  for (const script of doc.querySelectorAll("script[type='application/ld+json']")) {
    let data: unknown;
    try {
      data = JSON.parse(script.textContent ?? "");
    } catch {
      continue;
    }
    const candidates = Array.isArray(data)
      ? data
      : [data, ...((data as { "@graph"?: unknown[] })?.["@graph"] ?? [])];
    const posting = candidates.find((c: any) => c?.["@type"] === "JobPosting") as any;
    if (!posting) continue;

    const address = (
      Array.isArray(posting.jobLocation) ? posting.jobLocation[0] : posting.jobLocation
    )?.address;
    const location = address
      ? [address.addressLocality, address.addressRegion, address.addressCountry]
          .filter(Boolean)
          .join(", ")
      : null;
    const employmentType = Array.isArray(posting.employmentType)
      ? posting.employmentType.join(", ")
      : posting.employmentType;
    const logo = posting.hiringOrganization?.logo;

    return {
      title: clean(posting.title),
      company: clean(posting.hiringOrganization?.name),
      companyUrl: clean(posting.hiringOrganization?.sameAs),
      companyLogoUrl: clean(typeof logo === "string" ? logo : logo?.url),
      location: clean(location),
      employmentType: clean(employmentType?.replace(/_/g, "-").toLowerCase()),
      postedAt: clean(posting.datePosted),
      descriptionHtml: typeof posting.description === "string" ? posting.description : null,
    };
  }
  return null;
}

function readGuestCriteria(scope: ParentNode): Record<string, string> {
  const criteria: Record<string, string> = {};
  for (const item of scope.querySelectorAll(".description__job-criteria-item")) {
    const label = clean(item.querySelector(".description__job-criteria-subheader")?.textContent);
    const value = clean(item.querySelector(".description__job-criteria-text")?.textContent);
    if (label && value) criteria[label.toLowerCase()] = value;
  }
  return criteria;
}

function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

/** Returns null until the page has rendered at least a title and a description. */
export function extractJob(doc: Document, jobId: string): ExtractedJob | null {
  const scope = findScope(doc);
  const structured = readStructuredData(doc, jobId);

  const titleEl = firstMatch(scope, TITLE_SELECTORS);
  const title = clean(titleEl ? visibleText(titleEl) : null) ?? structured?.title ?? null;

  const descriptionEl = findDescriptionElement(scope);
  let descriptionText = descriptionEl ? descriptionTextOf(descriptionEl) : "";
  let descriptionHtml = descriptionEl ? sanitizedHtmlOf(descriptionEl) : "";
  if (!descriptionText && structured?.descriptionHtml) {
    descriptionHtml = structured.descriptionHtml;
    descriptionText = htmlToText(structured.descriptionHtml);
  }

  if (!title || descriptionText.length < 40) return null;

  const companyLink =
    firstMatch<HTMLAnchorElement>(scope, COMPANY_LINK_SELECTORS) ??
    firstMatch<HTMLAnchorElement>(scope, ["a[href*='/company/']"]);
  const companyTextEl = firstMatch(scope, COMPANY_TEXT_SELECTORS);
  const company =
    clean(companyLink ? visibleText(companyLink) : null) ??
    clean(companyTextEl ? visibleText(companyTextEl) : null) ??
    structured?.company ??
    null;

  const logo = firstMatch<HTMLImageElement>(
    scope,
    LOGO_SELECTORS,
    (img) => !!img.src && !img.src.startsWith("data:"),
  );

  const metaEl = firstMatch(scope, META_LINE_SELECTORS);
  const metaParts = metaEl ? textTokens(metaEl) : [];
  const insightTokens = uniq(
    INSIGHT_SELECTORS.flatMap((s) => Array.from(scope.querySelectorAll(s))).flatMap((el) =>
      textTokens(el),
    ),
  );
  const criteria = readGuestCriteria(scope);
  const allTokens = [...metaParts, ...insightTokens];
  // Criteria labels are localized, so keep the raw pairs even when the English lookups below miss.
  const criteriaInsights = Object.entries(criteria).map(([label, value]) => `${label}: ${value}`);

  const location =
    metaParts.find(
      (p) =>
        p !== company &&
        !POSTED_RE.test(p) &&
        !APPLICANTS_RE.test(p) &&
        !WORKPLACE_RE.test(p) &&
        !META_NOISE_RE.test(p),
    ) ??
    clean(scope.querySelector(".topcard__flavor--bullet")?.textContent) ??
    structured?.location ??
    null;

  return {
    externalId: jobId,
    url: canonicalJobUrl(jobId),
    pageUrl: doc.location.href,
    title,
    company,
    companyUrl:
      absoluteUrl(companyLink?.getAttribute("href") ?? null, doc.location.href) ??
      structured?.companyUrl ??
      null,
    companyLogoUrl: logo?.src ?? structured?.companyLogoUrl ?? null,
    location,
    workplaceType: allTokens.find((t) => WORKPLACE_RE.test(t)) ?? null,
    employmentType:
      allTokens.find((t) => EMPLOYMENT_RE.test(t)) ??
      criteria["employment type"] ??
      structured?.employmentType ??
      null,
    seniorityLevel:
      allTokens.find((t) => SENIORITY_RE.test(t)) ?? criteria["seniority level"] ?? null,
    salary: allTokens.find((t) => SALARY_RE.test(t)) ?? null,
    postedText:
      metaParts.find((p) => POSTED_RE.test(p)) ??
      clean(scope.querySelector(".posted-time-ago__text")?.textContent) ??
      null,
    postedAt: structured?.postedAt ?? null,
    applicantsText:
      metaParts.find((p) => APPLICANTS_RE.test(p)) ??
      clean(scope.querySelector(".num-applicants__caption")?.textContent) ??
      null,
    insights: [...insightTokens, ...criteriaInsights],
    descriptionText,
    descriptionHtml,
  };
}

/**
 * The job the detail pane is currently rendering, read from the link around
 * its title. Null on pages where the title isn't a link (e.g. `/jobs/view/`).
 */
export function detailPaneJobId(doc: Document): string | null {
  const titleEl = firstMatch(findScope(doc), TITLE_SELECTORS);
  const link =
    titleEl?.closest<HTMLAnchorElement>("a[href*='/jobs/view/']") ??
    titleEl?.querySelector<HTMLAnchorElement>("a[href*='/jobs/view/']");
  return link ? getJobIdFromUrl(link.href) : null;
}
