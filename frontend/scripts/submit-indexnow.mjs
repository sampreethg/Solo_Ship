/**
 * Submit public ShelfMind URLs to IndexNow (notifies Bing, Yahoo!, DuckDuckGo,
 * Ecosia, Yandex, Seznam, and other participating search engines simultaneously).
 *
 * Usage:
 *   1. Generate a random 32-char hex key and save it at:
 *        frontend/public/<INDEXNOW_KEY>.txt  (file contents = <INDEXNOW_KEY>)
 *   2. Deploy so https://<your-domain>/<INDEXNOW_KEY>.txt is publicly reachable.
 *   3. Run:
 *        $env:SITE_URL="https://your-domain.vercel.app"
 *        $env:INDEXNOW_KEY="your-key-here"
 *        node frontend/scripts/submit-indexnow.mjs
 */

const siteUrl = (process.env.SITE_URL || "").trim().replace(/\/+$/, "");
const key = (process.env.INDEXNOW_KEY || "").trim();

if (!siteUrl || !key) {
  console.error("Missing SITE_URL or INDEXNOW_KEY environment variable.");
  process.exit(1);
}

const host = new URL(siteUrl).host;
const keyLocation = `${siteUrl}/${key}.txt`;
const urlList = [`${siteUrl}/`, `${siteUrl}/login`, `${siteUrl}/llms.txt`];

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host, key, keyLocation, urlList }),
});

if (res.ok || res.status === 202) {
  console.log(`IndexNow accepted (${res.status}) for ${urlList.length} URLs on ${host}.`);
} else {
  const body = await res.text().catch(() => "");
  console.error(`IndexNow failed (${res.status}): ${body}`);
  process.exit(1);
}
