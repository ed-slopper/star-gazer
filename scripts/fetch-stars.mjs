// Fetches every repo a user has starred and writes data/stars.json.
// Usage: GITHUB_TOKEN=... node scripts/fetch-stars.mjs <username>
import { mkdir, writeFile } from "node:fs/promises";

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

const out = {
  generated_at: new Date().toISOString(),
  user: { login: u.login, name: u.name, avatar_url: u.avatar_url, html_url: u.html_url },
  stars,
};
await mkdir("data", { recursive: true });
await writeFile("data/stars.json", JSON.stringify(out));
console.log(`Wrote ${stars.length} stars for ${u.login}`);
