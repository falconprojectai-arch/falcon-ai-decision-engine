const tags = ['jsonschema', 'json-schema', 'openapi', 'webhooks', 'api-testing'];
const lookbackDays = 14;
const now = Date.now();
const fromdate = Math.floor(now / 1000 - lookbackDays * 86400);
const painTerms = ['error','failed','failure','not working',"doesn't work",'does not work','mismatch','invalid','wrong','problem','help','cannot','unable','unexpected','broken','issue','validation'];
const scopeTerms = ['json','schema','api','openapi','webhook','payload','contract','response','validation'];

function plainText(value) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/\s+/g, ' ').trim();
}
function safeMarkdown(value) {
  return String(value || '').split('[').join('&#91;').split(']').join('&#93;').split('*').join('&#42;').split('_').join('&#95;').split('|').join('&#124;').replace(/\r?\n/g, ' ').trim();
}
function scoreQuestion(q) {
  let link;
  try {
    const parsed = new URL(q.link);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'stackoverflow.com') return null;
    link = parsed.href;
  } catch { return null; }
  const title = plainText(q.title);
  const body = plainText(q.body);
  const all = (title + ' ' + body).toLowerCase();
  const titleLower = title.toLowerCase();
  const created = Number(q.creation_date || 0) * 1000;
  const ageDays = Math.max(0, (now - created) / 86400000);
  const hasPain = painTerms.some(term => all.includes(term));
  const titleHasPain = painTerms.some(term => titleLower.includes(term));
  const hasScope = scopeTerms.some(term => all.includes(term));
  const unanswered = q.is_answered === false || Number(q.answer_count || 0) === 0;
  if (!hasPain || !hasScope || !unanswered || ageDays > lookbackDays) return null;
  let score = 3 + (titleHasPain ? 2 : 0) + (Number(q.answer_count || 0) === 0 ? 1 : 0) + (Number(q.score || 0) > 0 ? 1 : 0) + (ageDays <= 3 ? 1 : 0);
  return {
    id: String(q.question_id),
    title,
    link,
    created: new Date(created).toISOString(),
    score,
    answers: Number(q.answer_count || 0),
    tags: Array.isArray(q.tags) ? q.tags : [],
    snippet: body.slice(0, 260),
    reason: 'unanswered technical problem; ' + (titleHasPain ? 'problem wording in title; ' : '') + (ageDays <= 3 ? 'posted within 3 days' : 'within 14-day window')
  };
}

const all = [];
for (const tag of tags) {
  const url = new URL('https://api.stackexchange.com/2.3/search/advanced');
  url.searchParams.set('site', 'stackoverflow');
  url.searchParams.set('order', 'desc');
  url.searchParams.set('sort', 'creation');
  url.searchParams.set('tagged', tag);
  url.searchParams.set('pagesize', '30');
  url.searchParams.set('fromdate', String(fromdate));
  url.searchParams.set('filter', 'withbody');
  const response = await fetch(url, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error('Stack Exchange API HTTP ' + response.status + ' for ' + tag);
  const payload = await response.json();
  if (!Array.isArray(payload.items)) throw new Error('Invalid Stack Exchange response for ' + tag);
  all.push(...payload.items);
}
const unique = new Map();
for (const q of all) {
  const item = scoreQuestion(q);
  if (!item) continue;
  const old = unique.get(item.id);
  if (!old || item.score > old.score) unique.set(item.id, item);
}
const candidates = [...unique.values()].sort((a,b) => b.score-a.score || b.created.localeCompare(a.created)).slice(0,10);
const lines = [
  '# Daily public demand scout — JSON/API contract validation',
  '',
  '- Generated: ' + new Date(now).toISOString(),
  '- Lookback: ' + lookbackDays + ' days',
  '- Source: Stack Exchange public API / Stack Overflow',
  '- Tags scanned: ' + tags.join(', '),
  '',
  '> These are public technical-support signals, not verified buyers. No outreach is sent. Review each post and follow its community rules before considering any response.',
  ''
];
if (!candidates.length) {
  lines.push('No qualifying unanswered technical pain signals were found in this scan window.');
} else {
  for (const item of candidates) {
    lines.push('## ' + safeMarkdown(item.title));
    lines.push('');
    lines.push('- Link: ' + item.link);
    lines.push('- Created: ' + item.created);
    lines.push('- Heuristic signal score: ' + item.score + '/8 (not buyer probability)');
    lines.push('- Answers: ' + item.answers);
    lines.push('- Tags: ' + item.tags.map(safeMarkdown).join(', '));
    lines.push('- Why surfaced: ' + item.reason);
    if (item.snippet) lines.push('- Context: ' + item.snippet.replace(/\|/g, '\\|'));
    lines.push('- Classification: public technical pain signal; buyer intent and willingness to pay are unverified');
    lines.push('');
  }
}
lines.push('## Guardrails','', '- No messages, comments, DMs, or proposals were sent.','- Scores, views, stars, and unanswered questions are not evidence of willingness to pay.','- Only consider a reply if the author explicitly asks for recommendations or help is permitted by the community.');
process.stdout.write(lines.join('\n') + '\n');
