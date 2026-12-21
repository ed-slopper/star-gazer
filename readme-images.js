// Finds usable images in a README. Shared by the page and scripts/fetch-stars.mjs.

// Badges, counters and sponsor buttons: images, but they say nothing about the project.
const JUNK = /shields\.io|badge|badgen\.net|travis-ci|circleci|codecov|coveralls|\/actions\/workflows\/|\/workflows\/.*\.svg|star-history|starchart|trendshift|opencollective|contrib\.rocks|ko-fi|buymeacoffee|deepwiki|discord(app)?\.com\/api|hits\.|komarev|skillicons|flagcdn|producthunt|deploy(-?button|\.svg)|\/button\.svg/i;

const attr = (tag, name) => new RegExp(`\\s${name}\\s*=\\s*["']?([^"'\\s>]+)`, "i").exec(tag)?.[1];
const isTiny = (tag) => ["width", "height"].some((n) => /^\d+(px)?$/.test(attr(tag, n) || "") && parseInt(attr(tag, n), 10) < 50);

function resolve(src, fullName, readmePath) {
  const root = `https://raw.githubusercontent.com/${fullName}/HEAD/`;
  try {
    src = src.replace(/&amp;/g, "&");
    const url = /^\/(?!\/)/.test(src) ? new URL(src.slice(1), root) : new URL(src, root + readmePath);
    if (url.protocol === "http:") url.protocol = "https:";
    if (url.protocol !== "https:") return null;
    const blob = /^\/([^/]+\/[^/]+)\/(?:blob|raw)\/(.+)$/.exec(url.pathname);
    if (url.hostname === "github.com" && blob) return `https://raw.githubusercontent.com/${blob[1]}/${blob[2]}`;
    return url.href;
  } catch {
    return null;
  }
}

/** Image URLs in document order, badges and tiny icons removed. */
export function readmeImages(text, fullName, readmePath = "README.md") {
  text = text.replace(/<!--[\s\S]*?-->/g, "").replace(/^[ \t]*(```|~~~)[\s\S]*?^[ \t]*\1/gm, "");

  const refs = {};
  for (const m of text.matchAll(/^ {0,3}\[([^\]]+)\]:\s*<?([^\s>]+)/gm)) refs[m[1].toLowerCase()] = m[2];

  const found = [];
  const re = /!\[([^\]]*)\](?:\(\s*<?([^\s)>]+)|\[([^\]]*)\])|(<img\s[^>]*>)|^\.\. (?:image|figure)::\s*(\S+)/gim;
  for (const [, alt, inline, ref, tag, rst] of text.matchAll(re)) {
    if (tag && isTiny(tag)) continue;
    const src = inline || rst || (tag ? attr(tag, "src") : refs[(ref || alt || "").toLowerCase()]);
    const url = src && resolve(src, fullName, readmePath);
    if (url && !JUNK.test(url) && !found.includes(url)) found.push(url);
  }
  return found;
}
