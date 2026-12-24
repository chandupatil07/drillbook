/**
 * Confidence scoring. Pure functions: no database, no clock of their own.
 *
 * Every time someone performs a step we learn something about it. That evidence
 * loses half its weight every `halfLifeDays`, because systems change underneath
 * documentation.
 *
 *   step    = sum(weight * value) / (sum(weight) + PRIOR)
 *   runbook = 60% weighted average of steps + 40% weakest critical step
 *
 * PRIOR is a constant amount of doubt. It keeps one success from meaning 100%,
 * and pulls the score towards 0 as the evidence weights decay.
 */
export const PRIOR = 0.35;
export const CRITICAL_WEIGHT = 3;
export const READY_AT = 70;
export const RISK_BELOW = 45;

const DAY = 86_400_000;
const OUTCOME_VALUE = { worked: 1, workaround: 0.5, failed: 0 };
const KIND_WEIGHT = { drill: 1, incident: 1.5 }; // a real incident is stronger proof

export function stepConfidence(evidence, { halfLifeDays, now }) {
  let positive = 0;
  let total = 0;
  for (const item of evidence) {
    const value = OUTCOME_VALUE[item.outcome];
    if (value === undefined) continue; // skipped steps prove nothing
    const ageDays = Math.max(0, (now - new Date(item.at).getTime()) / DAY);
    const weight = KIND_WEIGHT[item.kind] * 0.5 ** (ageDays / halfLifeDays);
    positive += weight * value;
    total += weight;
  }
  return total === 0 ? 0 : positive / (total + PRIOR);
}

function runbookScore(steps, evidenceByFingerprint, options) {
  if (steps.length === 0) return 0;
  let weighted = 0;
  let weights = 0;
  let weakestCritical = 1;
  for (const step of steps) {
    const value = stepConfidence(evidenceByFingerprint.get(step.fingerprint) ?? [], options);
    const weight = step.critical ? CRITICAL_WEIGHT : 1;
    weighted += value * weight;
    weights += weight;
    if (step.critical) weakestCritical = Math.min(weakestCritical, value);
  }
  const average = weighted / weights;
  const hasCritical = steps.some((s) => s.critical);
  return 100 * (hasCritical ? 0.6 * average + 0.4 * weakestCritical : average);
}

export function statusFor(score, tested) {
  if (!tested) return 'untested';
  if (score >= READY_AT) return 'ready';
  return score >= RISK_BELOW ? 'fading' : 'risk';
}

/**
 * Days until the score drops below READY_AT if nobody runs the book again.
 * Without new evidence every weight shrinks together, so the score only falls;
 * that lets us binary search instead of checking each day.
 */
function daysUntilStale(scoreAt) {
  if (scoreAt(0) < READY_AT) return 0;
  let low = 0;
  let high = 3650;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (scoreAt(middle) >= READY_AT) low = middle;
    else high = middle;
  }
  return high;
}

export function assessRunbook({ steps, evidence, halfLifeDays, now = Date.now() }) {
  const current = new Set(steps.map((s) => s.fingerprint));
  const byFingerprint = new Map();
  for (const item of evidence) {
    if (!current.has(item.fingerprint)) continue; // proof of an older wording
    if (!byFingerprint.has(item.fingerprint)) byFingerprint.set(item.fingerprint, []);
    byFingerprint.get(item.fingerprint).push(item);
  }

  const scoreAt = (days) => runbookScore(steps, byFingerprint, { halfLifeDays, now: now + days * DAY });
  const score = Math.round(scoreAt(0));

  const stepReports = steps.map((step) => {
    const items = (byFingerprint.get(step.fingerprint) ?? [])
      .filter((i) => i.outcome in OUTCOME_VALUE)
      .sort((a, b) => new Date(b.at) - new Date(a.at));
    const latest = items[0];
    return {
      key: step.key,
      confidence: Math.round(100 * stepConfidence(items, { halfLifeDays, now })),
      timesRun: items.length,
      lastOutcome: latest?.outcome ?? null,
      lastRunAt: latest?.at ?? null,
      // Open problem: the most recent attempt at this exact wording did not go to plan.
      openIssue: latest && latest.outcome !== 'worked' ? { outcome: latest.outcome, note: latest.note, at: latest.at } : null,
    };
  });

  const tested = stepReports.some((s) => s.timesRun > 0);
  return {
    score,
    status: statusFor(score, tested),
    daysUntilStale: daysUntilStale((days) => Math.round(scoreAt(days))),
    forecast: Array.from({ length: 13 }, (_, i) => ({ day: i * 10, score: Math.round(scoreAt(i * 10)) })),
    openIssues: stepReports.filter((s) => s.openIssue).length,
    steps: stepReports,
  };
}
