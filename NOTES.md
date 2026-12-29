# FeesPath research notes

Research done 29 Dec 2026 for the Cosmo Hacks 2026 entry. Every fact below has a source link. Where a fact could not be confirmed from an official or primary source, it says so.

## 1. Cosmo Hacks 2026 (what the judges want)

Sources: https://cosmohacks.devpost.com (overview, rules, prizes, resources), https://cosmohacks.devpost.com/rules, https://cosmohacks.devpost.com/resources, https://cosmohacks.com/judging.html (read via the Devpost API on 29 Dec 2026).

- Theme: "Tech for Student & Community Life". Free, online, students 13+.
- Divisions: Middle/High School (13-18) and College+ (undergraduate, master's, PhD). Judged separately. Teams of 1-4, same division.
- Build window: 19 Dec 2026 10:00 AM CST to 18 Jan 2027 4:00 PM CST. Projects must be created in the window; disclose prior work. Commit history is reviewed for prize eligibility.
- Must submit: public GitHub repo with code and commit history; a 2-3 minute demo video that STARTS by stating the division (required to qualify for prizes) and explains the idea, how it was built, how it works and how AI tools were used; a description listing team members and disclosing AI use.
- AI tools are allowed; participants must understand the work and explain how AI was used.
- Submission form has one required custom question: division dropdown ("Middle/High School" or "College+").
- Judging: five criteria, 20 points each: Creativity; Functionality; Technical implementation ("can the team explain its code, tools and choices?"); Impact and theme fit; Presentation ("does the demo explain the problem, solution and build process and show it working?"). Bonus: 3 points per workshop attended live (or recording takeaway if time-zone conflict), up to 21; attendance forms due 18 Jan 4 PM CST.
- Prizes relevant to us: College+ 1st $400, 2nd $200, 3rd $100. GradBuddy Best Overall Project $200 ("Help students decide how to pay for education. Judges consider GradBuddy API use, but it's optional."). Special awards: Most Creative, Best Beginner, Best Technical Implementation. Overall sponsor prizes go to the six division podium teams ranked by a shared panel.
- Dates: judging 18-22 Jan 2027; winners 23 Jan 2027 10:00 AM CST.
- Eligibility excludes Brazil, Crimea, Cuba, Iran, North Korea, Quebec, Russia. Nigeria is eligible.

## 2. GradBuddy Plan API

Sources: https://uat.gradbuddy.io/developers (JS app; content read from its bundle), https://plan.gradbuddy.io/openapi.yaml (OpenAPI 3.1 spec), https://plan.gradbuddy.io/health (tested live 29 Dec 2026: ok, version 2026.11.09).

- What it is: "Build a student-loan plan for one student and get a signed link that opens it on GradBuddy." Base URL https://plan.gradbuddy.io.
- Routes: POST /v1/plan (main), GET /v1/colleges?state=XX, GET /v1/colleges/{unit_id}, GET /v1/colleges/{unit_id}/majors, GET /v1/majors, GET /health.
- No API key ("The API has no keys, so it never returns 401"). CORS is open (access-control-allow-origin: *), so it can be called from the browser. Optional "partner": "your-app-name" field. Set a User-Agent for server-side calls (Cloudflare may 403 default clients).
- Privacy: "The service stores nothing about the student"; family_income is used only to estimate grants.
- Scope: US only. Colleges are IPEDS ids, home state is a required 2-letter US state, loans are US federal (Direct Subsidized/Unsubsidized, Parent PLUS) plus private loans. It does not cover Nigerian universities or NELFUND.
- Ease of use: easy. One POST with college, major, state and family_income returns explanation.title/lead/details, cost and aid estimates and a share link. Tested with the spec's example (University of Minnesota, Economics, MN, $48,000) and it returned a full plan.
- Free for nonprofits and schools; limits: up to 6 years, 20 scholarships, 256 KiB body; 503 solver_timeout possible.
- How FeesPath uses it: an optional "Planning a US college instead?" section (state -> colleges -> majors -> plan). Picking a state or college loads public lists; family income is sent only when the student presses the button. The Nigerian planner does not depend on it. Tested end to end in headless Chrome on 29 Dec 2026 (MN, University of Minnesota-Twin Cities, Economics, $48,000 returned a plan).

## 3. NELFUND and the Student Loans (Access to Higher Education) Act 2024

Primary sources
- NELFUND FAQ: https://nelf.gov.ng/faq. The page is a JavaScript app; its text was read from the site's own FAQ data at https://nelf.gov.ng/api/proxy/cms/api/faqs (30 entries, dated 4 Apr 2025 and 2 Jun 2025) on 29 Dec 2026.
- NELFUND portal: https://portal.nelf.gov.ng/auth/login (live 29 Dec 2026).
- State House, "In Detail: The Student Loan (Access to Higher Education) Act, 2024", 4 Apr 2024: https://statehouse.gov.ng/in-detail-the-student-loan-access-to-higher-education-act-2024/
- PLAC bill analysis of the 2024 Act (legal NGO, April 2024; an analysis, not the gazetted text): https://placng.org/i/wp-content/uploads/2024/04/Students-Loans-Access-to-Higher-Education-Repeal-And-Re-Enactment-Act-2024.pdf

Facts used in the app
- Act signed 3 Apr 2024; it repeals the 2023 Act (signed 12 Jun 2023). [PLAC]
- The 2024 Act removed the N500,000 family income threshold, the two-guarantor requirement and the parental-default disqualification. [PLAC, State House]
- Eligibility: Nigerian citizen admitted to a public tertiary institution set up by federal or state government (university, polytechnic, college of education) or a vocational/skills school licensed by the Federal Government. [PLAC] NELFUND FAQ: open to all public tertiary institutions; the first phase was federal institutions only; new and existing students; no age limit; Direct Entry students with a JAMB number can apply; no guarantor; apply every session. [FAQ]
- Private universities are not covered. [FAQ] The MD said in Dec 2025 the exclusion is temporary and would need a change in the law (Nairametrics, 18 Dec 2025, secondary): https://nairametrics.com/2025/12/18/nelfund-why-private-universities-are-excluded-from-student-loans
- Disqualification in the Act: beneficiaries of other Federal Government loan or scholarship schemes. [PLAC] NELFUND may deny applicants with a proven loan default, fake documents or exam-malpractice dismissal, or convictions for fraud, drugs, cultism, felony or dishonesty. [FAQ]
- What it covers: institutional charges (set by each institution, paid directly to the school) and optional upkeep paid monthly; upkeep only if you apply for both at registration. [FAQ] The 2024 Act widened cover from tuition only to tuition, other fees and a maintenance allowance. [State House, PLAC]
- Upkeep amount: N20,000 a month, confirmed by NELFUND's Director of Strategic Communications on 31 Mar 2026 (Premium Times, secondary quoting an official): https://www.premiumtimesng.com/news/more-news/868071-nelfund-says-students-upkeep-allowance-remains-n20000.html
- Details asked: institution, admission number, JAMB number, date of birth, NIN, BVN. Upload: scanned admission letter (compulsory for new students), student ID (optional). No payment before disbursement; disbursement within 30 days of approval. [FAQ] Application steps (portal, citizenship, JAMB or NIN verification, BVN and bank, choose institutional charges and/or upkeep): Nairametrics, 24 May 2024, quoting NELFUND's media lead: https://nairametrics.com/2024/05/24/how-to-apply-for-student-loan-as-portal-opens-on-today-by-nelfund/
- Interest: the FAQ says "Zero interest on the loan." Caveat: PLAC notes the 2024 Act dropped the 2023 Act's interest-free clause and s.28(3) refers to repaying "the loan and all charges". The app shows both.
- Repayment: due 2 years after NYSC (or exemption). Employed: 10% of salary deducted at source (FAQ); the Act says deductions must not exceed 10% of gross income (PLAC). Self-employed: 10% of monthly profit. You may pay more or repay early. Unemployed after 2 years post-NYSC: sworn court affidavit every 3 months. [FAQ, State House] The Board may exempt for death, hardship, equity, impossibility or cost of recovery. [PLAC] Employers must check loan status; the employer offence carries a fine of at least N2,000,000 and/or at least 1 year in prison. [PLAC] Default: penalties, legal action, credit score damage. [FAQ]
- Application windows: the 2025/2026 portal opened 23 Oct 2025 and was extended into March 2026 (Channels TV, 12 Mar 2026): https://www.channelstv.com/2026/03/12/nelfund-extends-student-loan-application-for-2025-2026-academic-session-again/ . 2026/2027 window: not confirmed, check the official site.

Could not verify
- The full gazetted text of the 2024 Act and most section numbers (only s.28(3) and s.28(4) are attributed, via PLAC).
- Whether NELFUND charges administrative fees (a Ministry of Education PDF on "standardised administrative charges" exists but was not read).
- Part-time eligibility (FAQ entries conflict: "all full-time students" vs "as long as the student has a JAMB number").
- Which state institutions are onboarded today. The app tells students to check their school is on the portal.

## 4. University fees

Federal universities do not charge tuition; they charge acceptance, registration and other "obligatory" or "sundry" charges.

- UNILAG (federal), 2023/2024, OFFICIAL: new students N116,325 (no lab) or N166,325 (lab); returning N80,750, N120,250 or N170,250 (medical); utility N15,000; Akoka/Yaba hostel N43,000. https://unilag.edu.ng/?p=26476 (15 Sep 2023). Original July 2023 schedule: https://unilag.edu.ng/?p=24374
- OAU (federal), 2023/2024, PRESS: new N131,000 to N164,000; returning N76,000 to N109,000. https://nairametrics.com/2023/09/26/oau-slashes-tuition-fees-amid-students-protest
- LASU (state), 2024/2025, PRESS, UNCONFIRMED: freshers N58,048 (stream 1) or N151,000 (stream 2); returning N25,000. https://www.legit.ng/education/1634588-lasu-school-fees-freshers-returning-students-how-pay (17 Jan 2025). Other sites give different figures.
- Private, 2025/2026, PRESS compilation: Covenant about N1.71M to N2.01M; Babcock about N813,000 to N2.0M (feeding and lodging extra); range across the ten most expensive private universities about N525,000 to N11.99M. https://nairametrics.com/2026/06/05/top-10-most-expensive-private-universities-in-nigeria-for-2025-2026/

Not used (no official schedule found): FUTA 2025/2026 (an aggregator reports N258,000 total for freshers), UI 2024/2025 amounts, LASU's official schedule. The app asks students to enter their own school's figure and shows these only as labelled examples.

## 5. Scholarships (official pages checked live on 29 Dec 2026)

1. Nigeria LNG Undergraduate Scholarship Scheme: https://nlngscholarships.smapply.io/prog/ugss . First-year students at federal or state universities, UTME 200+, aged 16 to 25. Open until 31 Dec 2026, 11:59pm WAT. Amount not stated officially.
2. MTN Foundation Science and Technology Scholarship: https://www.mtn.ng/scholarships/ . 300 level science and technology students at public institutions; N300,000 a year until graduation; 400 awards in 2026 (official page). 2026 round closed.
3. MTN Foundation Scholarship for Blind Students: same page. 200 and 300 level blind students at public institutions; N300,000 a year; 100 awards.
4. NNPC Limited/TotalEnergies National Merit Scholarship: https://csr-ngscholarship.totalenergies.com/scholarships/nmss . 100 or 200 level, UTME 200+, CGPA 2.5+ for 200 level. 2026/27 window 10 Nov to 16 Dec 2026, closed. Amount not stated officially.
5. NNPC/SNEPCo National University Scholarship: https://candidate.scholastica.ng/schemes/NNPCLTDSNEPCo26 . From 2nd year at public universities; CBT. Closed 30 Nov 2026. Amount not stated officially.
6. NNPC/Chevron JV National University Scholarship: https://candidate.scholastica.ng/schemes/2026CNLawards . Includes a visually impaired category; cannot be combined with Agbami. Closed 30 Jun 2026.
7. Federal Scholarship Board (Nigeria Award): https://education.gov.ng/federal-scholarships/ . The ministry page mentions a 50% increase, new polytechnic and STEM categories and 5% reserved for students with disabilities; no amounts or dates. 2026/27 status unknown.
8. PTDF In-Country Scholarship: https://scholarship.ptdf.gov.ng . Mostly postgraduate; undergraduate track details from press only. Status: check the portal.
9. Jim Ovia Foundation: https://jimoviafoundation.org . The official site says the 2026 cycle is closed.
10. Lagos State Scholarship Board: https://lagosscholarship.org/ (the www. address returned 404). For Lagos indigenes; amounts and CGPA rules are reported inconsistently, so the app says "check the official site".

Left out (no readable official page found): Agbami Medical and Engineering scholarship (aggregator-only details), Shell SPDC JV scholarship (official portal is a login page with no readable rules), NNPC/Seplat (official page blocked; press says closed 13 Mar 2026), other state bursaries.
