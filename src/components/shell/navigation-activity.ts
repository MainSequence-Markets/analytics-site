import type { RequestLogEntry } from "@/lib/debug/request-log";

const SNAPSHOT_SECTION_HREF: Record<string, string> = {
  overview: "/portfolio-analytics/overview",
  holdings: "/portfolio-analytics/holdings",
  performance: "/portfolio-analytics/performance",
  exposures: "/portfolio-analytics/exposures",
  token_exposures: "/portfolio-analytics/exposures",
  maturity_exposures: "/portfolio-analytics/exposures",
  relative: "/portfolio-analytics/relative",
  diagnostics: "/portfolio-analytics/diagnostics",
};

const COMPLETE_SNAPSHOT_HREFS = [...new Set(Object.values(SNAPSHOT_SECTION_HREF))];

export function calculatingNavigationHrefs(
  entries: RequestLogEntry[],
  inFlightResourceKeys: string[],
): Set<string> {
  const hrefs = new Set<string>();
  for (const entry of entries) {
    if (entry.status !== "pending") continue;
    for (const href of navigationHrefsForRequest(entry.path, entry.requestBody)) hrefs.add(href);
  }
  for (const cacheKey of inFlightResourceKeys) {
    for (const href of navigationHrefsForResource(cacheKey)) hrefs.add(href);
  }
  return hrefs;
}

export function navigationHrefsForRequest(path: string, requestBody?: string): string[] {
  const pathname = requestPathname(path);
  if (pathname.endsWith("/portfolio-analytics/snapshot")) {
    const sections = requestSections(requestBody);
    if (!sections.length) return COMPLETE_SNAPSHOT_HREFS;
    return [...new Set(sections.map((section) => SNAPSHOT_SECTION_HREF[section]).filter(Boolean))];
  }
  if (pathname.endsWith("/portfolio-analytics/curve-scenario/prepare")) {
    return ["/portfolio-analytics/shock-studio"];
  }
  if (pathname.endsWith("/portfolio-analytics/curve-scenario/run")) {
    return ["/portfolio-analytics/shock-studio", "/portfolio-analytics/scenario-impact"];
  }
  if (pathname.endsWith("/portfolio-analytics/curves/search")) {
    return ["/portfolio-analytics/shock-studio"];
  }
  if (pathname.includes("/workspace/single-security/")) return ["/single-security"];
  if (pathname.includes("/workspace/index-studio/")) return ["/index-studio"];
  return [];
}

export function navigationHrefsForResource(cacheKey: string): string[] {
  const key = parseResourceKey(cacheKey);
  if (!key) return [];
  if (key[0] === "portfolio-analytics-snapshot" && typeof key[1] === "string") {
    const href = SNAPSHOT_SECTION_HREF[key[1]];
    return href ? [href] : [];
  }
  if (key[0] === "pricing-curves" || key[0] === "pricing-curves-inventory") {
    return ["/portfolio-analytics/shock-studio"];
  }
  if (key[0] === "single-security-valuation") return ["/single-security"];
  if (key[0] === "index-studio") return ["/index-studio"];
  return [];
}

function requestPathname(path: string): string {
  try {
    return new URL(path, "http://navigation.local").pathname;
  } catch {
    return path.split("?", 1)[0];
  }
}

function requestSections(body?: string): string[] {
  if (!body) return [];
  try {
    const payload = JSON.parse(body) as { sections?: unknown };
    return Array.isArray(payload.sections)
      ? payload.sections.filter((section): section is string => typeof section === "string")
      : [];
  } catch {
    return [];
  }
}

function parseResourceKey(cacheKey: string): unknown[] | null {
  try {
    const value = JSON.parse(cacheKey) as unknown;
    return Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
