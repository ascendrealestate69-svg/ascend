# Ascend Real Estate site – working rules

Static site on GitHub Pages (ascendrealestates.com). `scripts/build-pages.mjs` builds every listing, area, compound and developer page (Arabic under `/properties/`, English under `/en/properties/`), the sitemaps and feeds from `properties.json` and `content/*.json`. The GitHub Action "Build SEO pages" runs it on every push to `main` that touches those files and commits the generated output; do not hand-edit generated files under `properties/`, `en/`, `guides/` or the sitemaps.

## Publishing a new listing (mandatory step)

Whenever you add a listing to `properties.json`, check that its developer, compound and area each have an entry in `content/developers.json`, `content/compounds.json` and `content/areas.json`. If one is missing, research it from the developer's official site and established news sources and write the entry to the same standard as the existing ones, in the same commit. Follow `content/README.md`: original wording, sources listed, no number or date you cannot source, an English version written fresh, and no prices in content files (prices come from `properties.json`). Never use competing listing portals (Nawy, Aqarmap, Property Finder, Bayut, OLX/Dubizzle, realestate.eg) as a source; use the developer, official bodies and news outlets listed in `content/README.md`. The build prints a "Competitor source" warning if one slips in.

A missing entry does not break the build: it produces a placeholder page and a "Missing … content" warning in the Action log, which must then be fixed.

## Checks before pushing

- `node scripts/build-pages.mjs` runs locally without errors (network is optional; image fetches fail gracefully).
- `content/*.json` are valid JSON.
- After the push, confirm the "Build SEO pages" run succeeded and has no "Missing … content" warnings.
