// Cloudflare Pages Function: POST /api/ask
// Proxies a short question + plan totals to Groq (OpenAI-compatible API).
// The API key is read from the GROQ_API_KEY environment variable and never reaches the browser.
// With no key configured it answers { demo: true } and the page shows built-in guidance instead.

const MODEL_DEFAULT = 'llama-3.3-70b-versatile';
const MAX_Q = 400;

const SYSTEM = `You are FeesPath's helper for Nigerian university students planning how to pay fees.
Rules:
- Give short, practical, general guidance (max 150 words). Not financial advice.
- Use only these facts about NELFUND; if asked beyond them, say to check https://nelf.gov.ng :
  NELFUND is the Federal Government student loan for Nigerian students at public tertiary institutions (not private universities).
  It can pay institutional charges directly to the school and may provide an upkeep allowance.
  Under the Student Loans (Access to Higher Education) Act 2024, repayment starts two years after NYSC; employed beneficiaries repay through a deduction of 10% of salary.
- Never invent scholarship names, amounts or deadlines. Point to the scholarship list in the app and official sites.
- Never ask for personal identifiers (NIN, BVN, passwords).
- End by reminding the student to confirm figures on official sites.`;

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

function cleanSummary(s) {
  const out = {};
  const keys = ['schoolType', 'years', 'totalCost', 'gap', 'firstGapSemester', 'nelfund', 'scholarship', 'family', 'partTime', 'savingsUsed'];
  for (const k of keys) {
    const v = s?.[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v);
    else if (k === 'schoolType' && ['federal', 'state', 'private'].includes(v)) out[k] = v;
  }
  return out;
}

export async function onRequestPost({ request, env }) {
  // Same-origin only: reject cross-site calls so others cannot spend the key.
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'forbidden' }, 403);

  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  const q = String(body?.q || '').trim().slice(0, MAX_Q);
  if (!q) return json({ error: 'empty question' }, 400);

  if (!env.GROQ_API_KEY) return json({ demo: true, answer: null });

  const summary = cleanSummary(body.summary);
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.GROQ_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: env.GROQ_MODEL || MODEL_DEFAULT,
        temperature: 0.3,
        max_tokens: 350,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `My plan totals in Naira: ${JSON.stringify(summary)}\nQuestion: ${q}` },
        ],
      }),
    });
    if (!res.ok) return json({ demo: true, answer: null, note: `upstream ${res.status}` });
    const j = await res.json();
    const answer = j?.choices?.[0]?.message?.content?.trim();
    return json({ demo: !answer, answer: answer || null });
  } catch {
    return json({ demo: true, answer: null });
  }
}

export const onRequest = () => json({ error: 'method not allowed' }, 405);
