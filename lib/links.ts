// News links must open. Checked before any order; a candidate whose link does not return 200 is dropped.
export async function linkOpens(url: string): Promise<boolean> {
  const headers = { "User-Agent": "Mozilla/5.0 (compatible; AnchorlinePilot/1.0)", Accept: "text/html,*/*" };
  try {
    const head = await fetch(url, { method: "HEAD", headers, redirect: "follow", signal: AbortSignal.timeout(8000) });
    if (head.status === 200) return true;
    // Some sites refuse HEAD; try GET once.
    const get = await fetch(url, { method: "GET", headers, redirect: "follow", signal: AbortSignal.timeout(8000) });
    return get.status === 200;
  } catch {
    return false;
  }
}
