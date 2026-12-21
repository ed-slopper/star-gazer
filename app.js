import { readmeImages } from "./readme-images.js";

(() => {
  "use strict";

  const PAGE = 30; // cards rendered per infinite-scroll batch
  const $ = (s) => document.querySelector(s);
  const els = {
    form: $("#userForm"), userInput: $("#userInput"), profile: $("#profile"),
    controls: $("#controls"), search: $("#search"), lang: $("#lang"), sort: $("#sort"),
    status: $("#status"), topics: $("#topics"), results: $("#results"),
    sentinel: $("#sentinel"), source: $("#source"),
  };

  const LANG_COLORS = {
    JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572A5", Go: "#00ADD8",
    Rust: "#dea584", Java: "#b07219", "C++": "#f34b7d", C: "#555555", "C#": "#178600",
    Ruby: "#701516", PHP: "#4F5D95", Swift: "#F05138", Kotlin: "#A97BFF", Dart: "#00B4AB",
    Shell: "#89e051", HTML: "#e34c26", CSS: "#563d7c", Vue: "#41b883", Svelte: "#ff3e00",
    Lua: "#000080", Zig: "#ec915c", Nix: "#7e7eff", Jupyter: "#DA5B0B",
    "Jupyter Notebook": "#DA5B0B", Haskell: "#5e5086", Elixir: "#6e4a7e", Scala: "#c22d40",
    "Objective-C": "#438eff", MDX: "#fcb32c", Dockerfile: "#384d54", PowerShell: "#012456",
  };

  const ICON_STAR = '<svg viewBox="0 0 16 16"><path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.75.75 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z"/></svg>';
  const ICON_FORK = '<svg viewBox="0 0 16 16"><path d="M5 5.372v.878c0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75v-.878a2.25 2.25 0 1 1 1.5 0v.878a2.25 2.25 0 0 1-2.25 2.25h-1.5v2.128a2.251 2.251 0 1 1-1.5 0V8.5h-1.5A2.25 2.25 0 0 1 3.5 6.25v-.878a2.25 2.25 0 1 1 1.5 0ZM5 3.25a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Zm6.75.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm-3 8.75a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0Z"/></svg>';

  let all = [];        // [{starred_at, repo}]
  let filtered = [];
  let shown = 0;
  let activeTopic = "";

  // ---------- helpers ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtNum = (n) => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k" : String(n);
  const ago = (iso) => {
    if (!iso) return "";
    const s = (Date.now() - new Date(iso)) / 1000;
    const units = [["y", 31536000], ["mo", 2592000], ["d", 86400], ["h", 3600], ["m", 60]];
    for (const [u, n] of units) if (s >= n) return Math.floor(s / n) + u + " ago";
    return "just now";
  };
  const setStatus = (msg, err = false) => { els.status.textContent = msg; els.status.classList.toggle("error", err); };

  // Keep only the fields we render (same shape as the Action's stars.json).
  const slim = (r) => ({
    full_name: r.full_name, name: r.name, html_url: r.html_url, description: r.description,
    homepage: r.homepage, language: r.language, topics: r.topics || [],
    stargazers_count: r.stargazers_count, forks_count: r.forks_count,
    pushed_at: r.pushed_at, archived: r.archived, fork: r.fork,
    owner: { login: r.owner.login, avatar_url: r.owner.avatar_url },
  });

  // ---------- data loading ----------
  async function loadSnapshot() {
    const res = await fetch("data/stars.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("no snapshot");
    return res.json();
  }

  async function loadLive(login) {
    const headers = { Accept: "application/vnd.github.star+json" };
    const uRes = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}`);
    if (uRes.status === 404) throw new Error(`User "${login}" not found.`);
    if (!uRes.ok) throw new Error(rateMsg(uRes));
    const user = await uRes.json();

    const stars = [];
    let url = `https://api.github.com/users/${encodeURIComponent(login)}/starred?per_page=100`;
    while (url) {
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error(rateMsg(res));
      const page = await res.json();
      for (const s of page) stars.push({ starred_at: s.starred_at, repo: slim(s.repo) });
      setStatus(`Loading… ${stars.length} stars`);
      const next = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get("Link") || "");
      url = next ? next[1] : null;
    }
    return { user, stars, generated_at: new Date().toISOString(), live: true };
  }

  function rateMsg(res) {
    if (res.status === 403 || res.status === 429) {
      const reset = res.headers.get("X-RateLimit-Reset");
      const when = reset ? new Date(reset * 1000).toLocaleTimeString() : "later";
      return `GitHub API rate limit hit (60 requests/hour without login). Try again after ${when}.`;
    }
    return `GitHub API error ${res.status}.`;
  }

  async function load(login) {
    els.results.className = "grid";
    els.results.innerHTML = Array.from({ length: 6 }, () => '<div class="card skel"></div>').join("");
    els.controls.hidden = true; els.topics.hidden = true; els.profile.hidden = true;
    setStatus("Loading…");

    let data = null;
    try {
      const snap = await loadSnapshot();
      if (!login || snap.user.login.toLowerCase() === login.toLowerCase()) data = snap;
    } catch { /* no snapshot: fall through to live */ }

    try {
      if (!data) {
        if (!login) { setStatus("Enter a GitHub username to see their stars."); els.results.innerHTML = ""; return; }
        data = await loadLive(login);
      }
    } catch (e) {
      els.results.innerHTML = "";
      setStatus(e.message, true);
      return;
    }

    all = data.stars;
    els.userInput.value = data.user.login;
    renderProfile(data.user, all.length);
    els.source.textContent = data.live
      ? "Live from the GitHub API"
      : `Snapshot synced ${ago(data.generated_at)}`;
    buildFilters();
    els.controls.hidden = false;
    readHash();
    apply();
  }

  // ---------- rendering ----------
  function renderProfile(u, count) {
    els.profile.innerHTML = `
      <img src="${esc(u.avatar_url)}&s=128" alt="">
      <div>
        <h1>${esc(u.name || u.login)}</h1>
        <div class="sub"><a href="${esc(u.html_url)}?tab=stars" target="_blank" rel="noopener">@${esc(u.login)}</a> · ${count} starred repos</div>
      </div>`;
    els.profile.hidden = false;
    document.title = `${u.login}'s stars · Star Viewer`;
  }

  function buildFilters() {
    const langs = {};
    for (const { repo } of all) if (repo.language) langs[repo.language] = (langs[repo.language] || 0) + 1;
    els.lang.innerHTML = '<option value="">All languages</option>' +
      Object.entries(langs).sort((a, b) => b[1] - a[1])
        .map(([l, n]) => `<option value="${esc(l)}">${esc(l)} (${n})</option>`).join("");

    const topics = {};
    for (const { repo } of all) for (const t of repo.topics) topics[t] = (topics[t] || 0) + 1;
    const top = Object.entries(topics).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 24);
    els.topics.innerHTML = top.map(([t, n]) => `<button class="chip" data-topic="${esc(t)}">${esc(t)} · ${n}</button>`).join("");
    els.topics.hidden = top.length === 0;
  }

  function apply() {
    const q = els.search.value.trim().toLowerCase();
    const lang = els.lang.value;
    filtered = all.filter(({ repo }) => {
      if (lang && repo.language !== lang) return false;
      if (activeTopic && !repo.topics.includes(activeTopic)) return false;
      if (!q) return true;
      return (repo.full_name + " " + (repo.description || "") + " " + repo.topics.join(" ")).toLowerCase().includes(q);
    });
    const by = {
      starred: (a, b) => new Date(b.starred_at) - new Date(a.starred_at),
      stars: (a, b) => b.repo.stargazers_count - a.repo.stargazers_count,
      updated: (a, b) => new Date(b.repo.pushed_at) - new Date(a.repo.pushed_at),
      name: (a, b) => a.repo.full_name.localeCompare(b.repo.full_name),
    }[els.sort.value];
    filtered.sort(by);

    for (const c of els.topics.querySelectorAll(".chip")) c.classList.toggle("active", c.dataset.topic === activeTopic);
    setStatus(filtered.length === all.length ? `${all.length} repos` : `${filtered.length} of ${all.length} repos`);
    writeHash();

    els.results.innerHTML = filtered.length ? "" : '<div class="empty">No repos match.</div>';
    shown = 0;
    more();
  }

  function more() {
    if (shown >= filtered.length) return;
    const frag = document.createDocumentFragment();
    for (const s of filtered.slice(shown, shown + PAGE)) frag.appendChild(card(s));
    shown += PAGE;
    els.results.appendChild(frag);
  }

  function card({ starred_at, repo: r }) {
    const el = document.createElement("article");
    el.className = "card";
    const color = LANG_COLORS[r.language] || "#8d96a0";
    el.innerHTML = `
      <div class="card-head">
        <img src="${esc(r.owner.avatar_url)}${r.owner.avatar_url.includes("?") ? "&" : "?"}s=48" alt="" loading="lazy">
        <a class="card-title" href="${esc(r.html_url)}" target="_blank" rel="noopener" title="${esc(r.full_name)}">
          <span class="owner">${esc(r.owner.login)} /</span> ${esc(r.name)}</a>
        ${r.archived ? '<span class="badge">archived</span>' : ""}
      </div>
      <p class="desc">${esc(r.description || "No description.")}</p>
      ${r.topics.length ? `<div class="topics">${r.topics.slice(0, 5).map((t) => `<button class="chip" data-topic="${esc(t)}">${esc(t)}</button>`).join("")}</div>` : ""}
      <div class="meta">
        ${r.language ? `<span><i class="dot" style="background:${color}"></i>${esc(r.language)}</span>` : ""}
        <span title="${r.stargazers_count} stars">${ICON_STAR}${fmtNum(r.stargazers_count)}</span>
        <span title="${r.forks_count} forks">${ICON_FORK}${fmtNum(r.forks_count)}</span>
        ${r.homepage ? `<a href="${esc(/^https?:\/\//i.test(r.homepage) ? r.homepage : "https://" + r.homepage)}" target="_blank" rel="noopener">site</a>` : ""}
        <span class="when" title="Starred ${esc(starred_at)}">★ ${ago(starred_at)}</span>
      </div>`;
    addImage(el, r);
    return el;
  }

  // Snapshot repos already carry `image`; for live ones, read the README here.
  // raw.githubusercontent.com doesn't count against the API rate limit.
  function findImages(r) {
    if (r.image !== undefined) return Promise.resolve(r.image ? [r.image] : []);
    r.imagesPromise ??= (async () => {
      for (const path of ["README.md", "readme.md", "Readme.md"]) {
        const res = await fetch(`https://raw.githubusercontent.com/${r.full_name}/HEAD/${path}`);
        if (res.ok) return readmeImages(await res.text(), r.full_name, path);
      }
      return [];
    })().catch(() => []);
    return r.imagesPromise;
  }

  async function addImage(el, r) {
    const urls = [...await findImages(r)];
    if (!urls.length) return;
    const link = document.createElement("a");
    link.className = "shot";
    link.href = r.html_url;
    link.target = "_blank";
    link.rel = "noopener";
    const img = document.createElement("img");
    img.alt = `${r.name} preview`;
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    img.onerror = () => { urls.length ? (img.src = urls.shift()) : link.remove(); };
    img.src = urls.shift();
    link.append(img);
    el.prepend(link);
  }

  // ---------- state in URL ----------
  function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    els.search.value = p.get("q") || "";
    els.lang.value = p.get("lang") || "";
    els.sort.value = p.get("sort") || "starred";
    activeTopic = p.get("topic") || "";
    setView(p.get("view") || localStorage.getItem("sv-view") || "grid");
  }
  function writeHash() {
    const p = new URLSearchParams();
    if (els.search.value) p.set("q", els.search.value);
    if (els.lang.value) p.set("lang", els.lang.value);
    if (els.sort.value !== "starred") p.set("sort", els.sort.value);
    if (activeTopic) p.set("topic", activeTopic);
    const h = p.toString();
    history.replaceState(null, "", location.pathname + location.search + (h ? "#" + h : ""));
  }
  function setView(v) {
    els.results.classList.toggle("list", v === "list");
    for (const b of document.querySelectorAll(".view-toggle button")) b.classList.toggle("active", b.dataset.view === v);
    localStorage.setItem("sv-view", v);
  }

  // ---------- events ----------
  let t;
  els.search.addEventListener("input", () => { clearTimeout(t); t = setTimeout(apply, 120); });
  els.lang.addEventListener("change", apply);
  els.sort.addEventListener("change", apply);
  document.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (chip) { activeTopic = activeTopic === chip.dataset.topic ? "" : chip.dataset.topic; apply(); window.scrollTo({ top: 0, behavior: "smooth" }); }
    const vb = e.target.closest(".view-toggle button");
    if (vb) setView(vb.dataset.view);
  });
  els.form.addEventListener("submit", (e) => {
    e.preventDefault();
    const u = els.userInput.value.trim();
    if (!u) return;
    const url = new URL(location.href);
    url.searchParams.set("user", u); url.hash = "";
    history.pushState(null, "", url);
    load(u);
  });
  window.addEventListener("popstate", () => load(new URLSearchParams(location.search).get("user")));
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement.tagName !== "INPUT") { e.preventDefault(); els.search.focus(); }
  });
  new IntersectionObserver((ents) => { if (ents[0].isIntersecting) more(); }, { rootMargin: "800px" }).observe(els.sentinel);

  load(new URLSearchParams(location.search).get("user"));
})();
