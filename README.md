# Belfast Company Finder

An installable Progressive Web App (PWA) that searches the Companies House public API for active Belfast-registered companies, then checks whether the company has exactly one active individual director and whether the director's Companies House birth month/year indicates an age of 60+.

## Important data limitation
Companies House exposes a director's **birth month and year**, not the day. The app therefore distinguishes:
- **Confirmed 60+**: the birth month is before the current month and the birth year makes the director at least 60.
- **Potential 60+**: the director's birth month is the current month and the birth year puts them on the 60th-birthday boundary; the exact day is unavailable.
- **Not 60+ / unknown**: excluded from matching.

The app does not display or export director names or dates of birth. It displays company-level records only.

## Architecture
- `public/`: static PWA frontend, suitable for GitHub Pages.
- `worker.js`: Cloudflare Worker API proxy. It keeps your Companies House API key off the public GitHub repository and browser.
- The Worker performs API requests to Companies House and returns company-level match results.

## Setup

### 1. Get a free Companies House API key
Create a Companies House developer account and API key:
https://developer.company-information.service.gov.uk/

### 2. Deploy the API proxy
1. Create a free Cloudflare account: https://dash.cloudflare.com/
2. Create a Worker named `belfast-company-finder-api`.
3. Paste the contents of `worker.js` into the Worker editor and deploy.
4. In Worker **Settings → Variables and Secrets**, add a secret named `CH_API_KEY` with your Companies House API key.
5. Add a secret named `APP_ORIGIN` with the exact GitHub Pages origin, e.g. `https://YOUR-USERNAME.github.io`. For local testing you can temporarily set `*`, but use the exact origin for normal use.
6. Copy the Worker URL, e.g. `https://belfast-company-finder-api.YOUR-SUBDOMAIN.workers.dev`.

### 3. Configure the PWA
1. Open `public/app.js`.
2. Replace `PASTE_YOUR_WORKER_URL_HERE` with your Worker URL.
3. Commit and push the files in this repository to GitHub.
4. In GitHub, open **Settings → Pages**, select **Deploy from a branch**, choose `main` and `/public`, then save.
5. Open the published Pages URL.

### 4. Install on phone or computer
- Android/Chrome: open the Pages URL → browser menu → **Install app** or **Add to Home screen**.
- Windows/Chrome or Edge: open the Pages URL → install icon in the address bar or browser menu.
- macOS: use Chrome/Edge install, or add the site to the Dock from Safari where supported.

## Filters
- Location (default: Belfast)
- Active company status (fixed)
- Minimum company age (default: 10 years)
- SIC codes (optional; comma-separated)
- Minimum director age (default: 60)
- Exactly one active individual director (fixed)

## Usage notes
- Company age is calculated from the incorporation date.
- SIC matching uses the Companies House advanced-search filter.
- The location filter is based on the registered-office location text supplied by Companies House. It is not a legal boundary or trading-location search.
- Companies House API rate limits apply (currently 600 requests per five minutes). Searches are sequential and the app pauses between company officer lookups.
- Large searches may take time. Use SIC codes to narrow the search.
- This tool is for research using public company-register data. Respect Companies House terms and applicable data-protection rules. Do not use results to harass, discriminate against, or target individuals.

## Local preview
You can preview the frontend with any static file server from the repository root, serving the `public` folder. The API Worker must still be deployed and configured.
