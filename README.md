# FeesPath

Plan how to pay for university in Nigeria. A student enters their school type, course length, fees, living costs, family contribution, savings and part-time income, and FeesPath shows:

1. A semester-by-semester funding plan, and the semester where the money runs out.
2. A NELFUND (Nigerian Education Loan Fund) checklist with the official apply link, what the loan covers, and a repayment estimate that is clearly labelled, with its assumptions and the terms in the Student Loans (Access to Higher Education) Act 2024.
3. A scholarship matcher built from a small, hand-checked list. Every entry has its official link and a "last verified" date.
4. A "compare options" view that adds family money, savings, part-time work, NELFUND and scholarships one at a time, so you can see what each is worth. The plan can be printed, saved as PDF, copied as text or shared as a link.

There is also an optional section for students planning a US college, which uses the free GradBuddy Plan API.

FeesPath is guidance, not financial advice. Rules, amounts and deadlines change; every fact in the app links to the official page to check.

Built for Cosmo Hacks 2026 (College+ division). Built during the event; first commit 29 December 2026 (see `git log`).

## Screenshots

See `screenshots/` (mobile 375px and desktop, made with headless Chrome).

## Run it

No build step and no dependencies. Any static file server works:

```
npx serve .            # or: python -m http.server 5173
```

Open http://localhost:5173 (or the port shown). Opening `index.html` straight from disk will not work, because the page loads its data files with `fetch`.

Run the tests (Node 18 or newer):

```
npm test               # runs node --test
```

## Deploy (Cloudflare Pages)

The repo root is the site. On Cloudflare Pages, set no build command and set the output directory to `/`. `functions/api/ask.js` becomes the `/api/ask` endpoint. To turn on the AI helper, add a `GROQ_API_KEY` environment variable (optionally `GROQ_MODEL`). Without it the helper runs in demo mode and shows built-in guidance. `_headers` sets a strict Content Security Policy.

## How it works

- `js/calc.js`: all the maths, as pure functions with no DOM access. These are `buildPlan`, `estimateRepayment`, `compareScenarios`, `matchScholarships`, `encodePlan` and `decodePlan`. Each session's costs are split into two semesters and grow by the yearly fee increase. Money is used in this order: scholarship, then NELFUND (institutional charges plus upkeep), family, part-time work and finally savings. Spare family or work money goes into savings for later.
- `js/app.js`: the user interface in plain JavaScript. Bars and tables are drawn in HTML/CSS, with no chart library.
- `js/gradbuddy.js`: the optional US-college planner, calling `https://plan.gradbuddy.io` (no key; CORS open).
- `data/facts.json`, `data/scholarships.json`: every fact used, each with its source URL.
- `functions/api/ask.js`: a Cloudflare Pages Function that sends questions to Groq. The key stays on the server, the function only accepts requests from the site's own origin, and questions are limited to 400 characters. It only sends plan totals, never names.
- `tests/calc.test.js`: 17 unit tests for the calculation logic.

### Repayment estimate assumptions

- No interest. NELFUND's FAQ says "Zero interest on the loan". The 2024 Act refers to repaying "the loan and all charges", so the app tells students to check.
- The maximum 10% of monthly salary is deducted. The Act says deductions must not exceed 10% of gross income.
- Salary rises 5% a year.
- NYSC takes 1 year, and repayment starts 2 years after it.

## Privacy

- No accounts, no analytics, no trackers, no web fonts.
- The plan is kept only in your browser (`localStorage`), and only if you press "Save on this device".
- A share link stores the numbers inside the link's `#fragment`, which browsers do not send to the server.
- The GradBuddy and AI helper calls happen only when you press their buttons.

## Sources

The full research notes, with dates, are in `NOTES.md`. The main sources are:

- NELFUND: https://nelf.gov.ng (FAQ), application portal https://portal.nelf.gov.ng
- State House summary of the 2024 Act: https://statehouse.gov.ng/in-detail-the-student-loan-access-to-higher-education-act-2024/
- PLAC analysis of the 2024 Act: https://placng.org/i/wp-content/uploads/2024/04/Students-Loans-Access-to-Higher-Education-Repeal-And-Re-Enactment-Act-2024.pdf
- NELFUND upkeep statement (Premium Times, 31 Mar 2026): https://www.premiumtimesng.com/news/more-news/868071-nelfund-says-students-upkeep-allowance-remains-n20000.html
- UNILAG fees: https://unilag.edu.ng/?p=26476
- Scholarship pages: see `data/scholarships.json`
- GradBuddy Plan API: https://uat.gradbuddy.io/developers, spec at https://plan.gradbuddy.io/openapi.yaml
- Chart colours: a validated colour-blind-safe categorical palette. The compare view also has a table version and a legend, so colour is never the only cue.

## AI use disclosure

The developer used Claude Code (Anthropic) as a coding assistant to research sources, write and refactor code, write the unit tests and take the screenshots. The developer chose the problem, the design and the features, and reviewed and tested the code and facts. The developer can explain every part of the code. The in-app "Ask about your plan" helper is optional and uses a Groq-hosted open model through a server-side proxy. It is labelled as AI and its answers say they can be wrong.

## License

MIT, see `LICENSE`.
