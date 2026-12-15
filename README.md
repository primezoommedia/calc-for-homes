# Calc for Homes (PLACEHOLDER NAME)

Simple, dependency-free static website: free worldwide real estate calculators.
Built locally only — **not deployed, no domain bought, not pushed to GitHub.**

## Placeholder name & domain — READ FIRST

The brand name is **not final** (owner will decide later). "Calc for Homes" and
`https://calcforhomes.com` are placeholders used everywhere so the site can be
reviewed as a whole.

### How to rename
1. `assets/js/calculators.js` — update `SITE.name`, `SITE.tagline`, `SITE.domain`
   at the top of the file.
2. Search/replace the visible name and domain across the HTML/XML/TXT files:
   `grep -rl "Calc for Homes" . | xargs sed -i 's/Calc for Homes/NEW NAME/g'`
   `grep -rl "calcforhomes.com" . | xargs sed -i 's/calcforhomes.com/NEW-DOMAIN/g'`
   (Also update the contact email `hello@calcforhomes.com` in `contact/index.html`.)
3. Rename the folder/repo if desired. No other code changes are needed —
   calculators, URLs and design are name-independent.

## Structure
- `index.html` — homepage with tool search + categories
- One folder per tool (`cap-rate-calculator/`, `rental-property-calculator/`,
  `mortgage-calculator/` hub, `mortgage-payoff-calculator/`,
  `rent-vs-buy-calculator/`, `refinance-break-even-calculator/`,
  `property-tax-calculator/`, `real-estate-commission-calculator/`)
- `blog/` — index + 7 launch guides (one per tool)
- `about/`, `contact/`, `privacy-policy/`, `terms/`
- `assets/css/style.css`, `assets/js/calculators.js` (all maths + page wiring)
- `sitemap.xml`, `robots.txt`, `llms.txt`, `favicon.svg`, `vercel.json`
- `tests/calc.test.js` — Node tests for every calculator formula

## Run locally
`python3 -m http.server 8000` in this folder, then open http://localhost:8000/

## Tests
`node tests/calc.test.js`

## Before launch (owner decisions)
- Final name + domain purchase, then rename as above and update canonical/OG/sitemap domain
- GitHub repo + Vercel deploy, connect domain (apex + www)
- Search Console + GA4, submit sitemap
- Verify rent-vs-buy keyword data in Ahrefs/Semrush when available (research flagged weak source)
