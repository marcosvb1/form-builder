export const SITE_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** An OpenAnalytics script address, as its site's settings page gives it. */
export function scriptUrlOf(value: string): string | null {
  const raw = value.trim().match(/src=["']([^"']+)["']/)?.[1] ?? value.trim();
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (!url.pathname.endsWith("/script.js")) return null;
  const siteId = url.searchParams.get("siteId");
  if (!siteId || !SITE_ID.test(siteId)) return null;
  return `${url.origin}${url.pathname}?siteId=${siteId}`;
}


/** The same OpenAnalytics, another of its sites: the address always keeps the organization's origin. */
export function siteScript(orgScript: string, siteId: string | null | undefined): string {
  if (!siteId || !SITE_ID.test(siteId)) return orgScript;
  const url = new URL(orgScript);
  return `${url.origin}${url.pathname}?siteId=${siteId}`;
}
