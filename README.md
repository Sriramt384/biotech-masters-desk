# Biotech Masters Desk

A 2027 master's application tracker for clinical research, regulatory affairs, medical biotechnology and pharmaceutical biotechnology in Ireland, Canada, Singapore and Malaysia.

- **Today** shows priority matches, international deadlines and a saved daily briefing.
- **Catalogue** filters verified programme and funding records by country, field and application window.
- **Apply list** tracks shortlisted, drafting and submitted applications and exports their dates, links and notes to CSV.
- **Updates** shows published openings, active deadlines and rounds that need confirmation.
- **IELTS Academic** compares scores against the published thresholds on programme cards. Scores, notes and statuses are stored in the current browser.

## Run locally

Prerequisite is Node.js 22.13 or newer.

```sh
npm ci
npm run dev
```

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

## Publish on GitHub Pages

Set the repository’s **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The deployment workflow runs on pushes to `main` and can be run manually on the **Actions** tab. The deploy job reports the site URL. Site assets use relative paths for repository Pages URLs.

## Refresh the catalogue

Use [src/data/opportunities.json](src/data/opportunities.json) for additions and updates. Keep existing IDs stable to preserve local shortlists. Use an ISO date for the last review and for every published opening or deadline. Add the official programme page and the official source for dates when they differ.

Use `dated` for published cutoffs with confirmed intake availability, `rolling` for rolling or year-round admissions, `open` for an open round with an unverified deadline, and `watch` when the next relevant opening is unverified. The app applies dated windows in each institution’s local time zone. Check the linked portal for cutoff times, available seats, academic equivalencies and accepted IELTS evidence.
