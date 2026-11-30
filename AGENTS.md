# Website conventions

- This is a zero-build HTML/CSS/vanilla JS website. Node dependencies are local development checks only.
- Keep the Swiss design contract described in `DESIGN.md`. Tokens live in `assets/swiss-tokens.css`; the independent expected values, component classes and typography roles live in `design/swiss.json`.
- Reuse existing tokens and components. Do not regenerate or weaken the contract just to make a violation pass. Intentional design changes should update tokens, contract and documentation together.
- After website changes, run `npm run lint` (static checks plus Chromium across desktop/mobile and article/filter states). Install its browser with `npx playwright install chromium` if needed. Report a missing prerequisite as such; do not claim a skipped browser check passed.
- When changing the linter, also run `npm test` and `npm run test:browser`.
- Keep `.local/style-atlas/` and generated `.cache/` screenshots local and Git ignored. Do not commit dependencies or generated browser output.

- Editorial content: use the numbered ABOUT / PROJECTS / WRITING / TOOLS order. Identity facts appear only in the Hero. Keep descriptions factual; do not add slogans, invented dates, results or contact details. Mono typography is intentional for indices, dates, tags, metrics and badges.

- Keep core content in the checked-in HTML. After content or frontend asset changes run `npm run sync:content`, then `npm run lint`. Share render templates through `assets/templates.js`; do not leave empty JS-only content containers. Article links must remain usable without JavaScript.
