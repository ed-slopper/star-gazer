# ⭐ Star Viewer

A GitHub Pages site that pulls in every repo you've starred so you can scroll, search and filter them.

**Live:** https://ed-slopper.github.io/star-viewer/

- Infinite-scroll grid or list view
- Shows the first image from each README (badges skipped) above the description
- Search across names, descriptions and topics (press `/` to focus)
- Filter by language or topic, sort by starred date, stars, last update or name
- Filters live in the URL hash, so views are shareable

## How it works

A GitHub Action (`.github/workflows/pages.yml`) runs on every push and every 6 hours. It fetches the repo owner's stars with `scripts/fetch-stars.mjs`, writes `data/stars.json`, and deploys the site to Pages. The page reads that snapshot, so it never hits the API rate limit.

Want someone else's stars? Type their username in the box, or use `?user=octocat`. That loads live from the GitHub API (60 requests/hour without login).

## Use it for your own account

Fork this repo, then go to **Settings → Pages → Source: GitHub Actions** and run the workflow. It picks up the fork owner's stars automatically.
