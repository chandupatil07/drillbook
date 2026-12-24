const OUTCOME_LABEL = {
  worked: 'Worked',
  workaround: 'Needed a workaround',
  failed: 'Failed',
  skipped: 'Skipped',
  pending: 'Not reached',
};

const utc = (date) => `${new Date(date).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
const cell = (text) => String(text).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');

export function minutesBetween(start, end) {
  return Math.max(0, Math.round((new Date(end) - new Date(start)) / 60_000));
}

/** Markdown summary of a run, ready to paste into a postmortem. */
export function runToMarkdown(run) {
  const lines = [
    `# ${run.kind === 'incident' ? 'Incident' : 'Drill'}: ${run.runbookTitle}`,
    '',
    `- Service: ${run.service}`,
    `- Runbook version: ${run.runbookVersion}`,
    `- Started: ${utc(run.startedAt)} by ${run.startedByName}`,
    run.endedAt
      ? `- Ended: ${utc(run.endedAt)} (${minutesBetween(run.startedAt, run.endedAt)} min, ${run.status})`
      : '- Ended: still running',
    '',
    '| # | Step | Outcome | By | At |',
    '|---|---|---|---|---|',
    ...run.steps.map((s, i) => {
      const at = s.resolvedAt ? utc(s.resolvedAt) : '';
      return `| ${i + 1} | ${cell(s.title)} | ${OUTCOME_LABEL[s.outcome]} | ${cell(s.resolvedByName ?? '')} | ${at} |`;
    }),
  ];
  const problems = run.steps.filter((s) => s.note);
  if (problems.length > 0) {
    lines.push('', '## Notes', '', ...problems.map((s) => `- **${cell(s.title)}**: ${cell(s.note)}`));
  }
  if (run.summary) lines.push('', '## Summary', '', run.summary);
  return `${lines.join('\n')}\n`;
}
