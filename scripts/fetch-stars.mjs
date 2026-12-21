// Fetches every repo a user has starred and writes data/stars.json.
// Usage: GITHUB_TOKEN=... node scripts/fetch-stars.mjs <username>
import { mkdir, writeFile } from "node:fs/promises";
import { readmeImages } from "../readme-images.js";

const login = process.argv[2] || process.env.STAR_USER;
if (!login) { console.error("usage: node scripts/fetch-stars.mjs <username>"); process.exit(1); }

const headers = { "User-Agent": "star-viewer", Accept: "application/vnd.github.star+json" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function get(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res;
}

const u = await (await get(`https://api.github.com/users/${login}`)).json();
const stars = [];
let url = `https://api.github.com/users/${login}/starred?per_page=100`;
while (url) {
  const res = await get(url);
  for (const { starred_at, repo: r } of await res.json()) {
    stars.push({
      starred_at,
      repo: {
        full_name: r.full_name, name: r.name, html_url: r.html_url, description: r.description,
        homepage: r.homepage, language: r.language, topics: r.topics || [],
        stargazers_count: r.stargazers_count, forks_count: r.forks_count,
        pushed_at: r.pushed_at, archived: r.archived, fork: r.fork,
        owner: { login: r.owner.login, avatar_url: r.owner.avatar_url },
      },
    });
  }
  url = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get("link") || "")?.[1];
}

// First README image that really loads as an image. null = none found;
// undefined (left out of the JSON) = lookup failed, so the page tries by itself.
async function firstImage(fullName) {
  const res = await fetch(`https://api.github.com/repos/${fullName}/readme`, {
    headers: { ...headers, Accept: "application/vnd.github+json" },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status} reading README`);
  const { content, path } = await res.json();
  const text = Buffer.from(content, "base64").toString("utf8");
  for (const url of readmeImages(text, fullName, path).slice(0, 6)) {
    try {
      // No auth header here: these can be third-party hosts.
      const img = await fetch(url, { headers: { "User-Agent": "star-viewer" }, signal: AbortSignal.timeout(10000) });
      await img.body?.cancel();
      if (img.ok && img.headers.get("content-type")?.startsWith("image/")) return url;
    } catch { /* dead link: try the next one */ }
  }
  return null;
}

const queue = [...stars];
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let s; (s = queue.shift());) {
    try { s.repo.image = await firstImage(s.repo.full_name); }
    catch (e) { console.warn(`${s.repo.full_name}: ${e.message}`); }
  }
}));
console.log(`Found README images for ${stars.filter((s) => s.repo.image).length} repos`);

const out = {
  generated_at: new Date().toISOString(),
  user: { login: u.login, name: u.name, avatar_url: u.avatar_url, html_url: u.html_url },
  stars,
};
await mkdir("data", { recursive: true });
await writeFile("data/stars.json", JSON.stringify(out));
console.log(`Wrote ${stars.length} stars for ${u.login}`);
