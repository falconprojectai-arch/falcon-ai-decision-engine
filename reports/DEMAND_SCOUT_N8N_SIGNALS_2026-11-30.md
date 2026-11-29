# Demand Scout Addendum — 2026-11-30

## Scope
Second-pass discovery focused on current public n8n/AI-agent community job posts and discussions where API payload validation, retries, and structured output may be relevant. No posts, DMs, applications, comments, or promotional submissions were made.

## Findings

### 1. n8n AI Automation Engineer — paid but not a qualified product lead
- URL: https://community.n8n.io/t/hiring-ai-automation-engineer-n8n-ai-agents-for-small-business-client-projects-remote-20-55-hr/330154
- Published: 2026-11-23.
- Posted scope: remote AI automation engineering for small-business clients, connecting scheduling, phones, messaging, CRM and QuickBooks through n8n, agents and API integrations.
- Advertised rate: $20–$55/hour; 3–6 months; paid trial.
- Status: closed by forum moderators on 2026-11-23; replies closed.
- Fit: not qualified for JSON Contract Tester. This is a broad engineering role, not a request to buy a JSON contract validation tool or review.

### 2. n8n workflow contractor — paid but not a qualified product lead
- URL: https://community.n8n.io/t/looking-for-n8n-contractors-for-ongoing-project-work/325902
- Published: 2026-11-02.
- Posted scope: workflow builds at $300–$900 each, 2–4 builds/month at scale; asks contractors to handle error cases, fallbacks and retries.
- Status: closed and unlisted on 2026-11-02.
- Fit: adjacent technical pain (error handling/retries), but requires n8n workflow delivery and portfolio/Loom evidence. Not a direct request for JSON contract validation; do not count as a qualified lead.

### 3. Lead management workflow request — adjacent, not qualified
- URL: https://community.n8n.io/t/looking-to-hire-an-n8n-expert-to-build-a-lead-management-automation-workflow/326857
- Published: 2026-11-05.
- Scope includes lead collection, validation, duplicate identification and AI categorization.
- Fit: contains a data-validation component, but the paid request is for an end-to-end n8n workflow, not standalone JSON contract testing. No outreach made; not counted as a lead.

### 4. Duplicate API operations on retries — useful pain signal, not buyer intent
- URL: https://community.n8n.io/t/how-do-you-prevent-duplicate-api-operations-when-workflows-retry-failed-requests/329364
- Public discussion in n8n Questions category; 285 views, 7 likes, 17 participants at scrape time.
- Fit: idempotency and API retry correctness are adjacent to our test suite, but the thread is a community question, not a purchase request. No promotional reply made.

## Marketplace status
Agensi open requests still include only:
- a broad zero-cost AI-agent business growth/revenue playbook request (not JSON/API validation and no bounty);
- a TLA+ model-checking helper request (unrelated).
The published JSON Contract Tester skill remains live and security-approved, but reports 0 uses and no ratings/reviews. This is not evidence of demand.

## Updated qualification
- Qualified JSON/API buyer leads: **0**
- Adjacent public demand signals reviewed: **4**
- Confirmed currently open, directly matching paid buyer requests: **0**
- Outreach/applications/comments/submissions: **0**
- Orders: **0**
- Verified settled revenue: **$0**

## Decision
Do not pivot into general n8n implementation work: that is outside the product's current offer and would require a different delivery capability. Keep the offer narrow: redacted JSON payload/schema contract review and deterministic validation. Next discovery pass should prioritize public requests explicitly mentioning malformed API responses, schema drift, structured-output failures, webhook payload validation, or contract-test coverage.
