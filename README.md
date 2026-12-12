# IB to DACH Business Pulse (`yavuzuf/ib-dach-business-pulse-feed`)

Automated intelligence dashboard for **international higher education and German-language economics and business studies in Germany and Switzerland**, generated from the InfraPulse template.

- **Domains (9):** Study & Campus, Careers, Research & Policy, International Students, Germany Economy, Swiss Economy, Europe & Markets, Life in Germany, Life in Switzerland
- **Sources:** 25 RSS/Atom feeds listed in `config/domain.json`.
- **CVE feed:** disabled for this topic (`cve.enabled = false` in `config/domain.json`).
- **Executive Summary:** the workflow asks Gemini for a short summary after each collection run (`scripts/generate_summary.py`).
- **Automation:** `.github/workflows/update-feed.yml` runs every 6 hours: tests, collector, validation, summary, commit.

## Setup checklist

1. Repository must be **Public** (the dashboard reads `raw.githubusercontent.com`).
2. Add the repository secret `GEMINI_API_KEY` (Settings > Secrets and variables > Actions).
   Optional: secret `NVD_API_KEY`, variable `GEMINI_MODEL`.
3. Run the workflow once (Actions > Update IB DACH Business Pulse Feed > Run workflow).
4. Paste the content of `dist/index.html` into a Google Sites "Embed code" box
   (append `?embed=1` when hosting it elsewhere to drop the header offset).

## Changing topics, sources or domains

Everything topic-specific lives in `config/domain.json`. After editing it:

```
python scripts/pulse_config.py     # validate
npm ci && npm run build            # regenerates assets/config.js and dist/index.html
python -m unittest discover -s tests
```

## Layout

```
config/domain.json      topic definition (single source of truth)
scripts/                collector, validator, summary generator, build
assets/                 dashboard JS/CSS (config.js and tailwind.css are generated)
dist/index.html         self-contained page for embedding
data/                   news.json, summary.json, health.json (written by the workflow)
tests/                  unit tests
```
