import { describe, expect, it } from 'vitest';
import { minutesBetween, runToMarkdown } from '../src/domain/report.js';

const at = (time) => new Date(`2026-01-01T${time}Z`);

const worked = { title: 'Freeze writes', outcome: 'worked', note: '', resolvedByName: 'Asha', resolvedAt: at('10:04:00') };
const failed = { title: 'Promote the replica', outcome: 'failed', note: 'Permission denied', resolvedByName: 'Ravi', resolvedAt: at('10:09:00') };
const pending = { title: 'Tell support', outcome: 'pending', note: '' };

const finished = {
  kind: 'incident',
  runbookTitle: 'Restore the primary database',
  runbookVersion: 3,
  service: 'postgres',
  status: 'completed',
  startedByName: 'Asha',
  startedAt: at('10:00:00'),
  endedAt: at('10:12:00'),
  steps: [worked, failed],
  summary: 'Back up after a manual promote.',
};
const active = { ...finished, kind: 'drill', status: 'active', endedAt: undefined, steps: [worked, pending], summary: '' };

describe('minutesBetween', () => {
  it('rounds to the nearest minute', () => {
    expect(minutesBetween(at('10:00:00'), at('10:12:29'))).toBe(12);
    expect(minutesBetween(at('10:00:00'), at('10:12:30'))).toBe(13);
  });

  it('accepts ISO strings', () => {
    expect(minutesBetween('2026-01-01T23:50:00Z', '2026-01-02T00:05:00Z')).toBe(15);
  });

  it('is never negative', () => {
    expect(minutesBetween(at('10:05:00'), at('10:00:00'))).toBe(0);
  });
});

describe('runToMarkdown', () => {
  it('writes the full report of a finished run', () => {
    expect(runToMarkdown(finished)).toBe(`# Incident: Restore the primary database

- Service: postgres
- Runbook version: 3
- Started: 2026-01-01 10:00 UTC by Asha
- Ended: 2026-01-01 10:12 UTC (12 min, completed)

| # | Step | Outcome | By | At |
|---|---|---|---|---|
| 1 | Freeze writes | Worked | Asha | 2026-01-01 10:04 UTC |
| 2 | Promote the replica | Failed | Ravi | 2026-01-01 10:09 UTC |

## Notes

- **Promote the replica**: Permission denied

## Summary

Back up after a manual promote.
`);
  });

  it('says an active run is still running and leaves unreached steps blank', () => {
    const report = runToMarkdown(active);
    expect(report).toContain('# Drill: Restore the primary database\n');
    expect(report).toContain('- Ended: still running\n');
    expect(report).toContain('| 2 | Tell support | Not reached |  |  |\n');
  });

  it('escapes every | in a note', () => {
    const steps = [{ ...failed, note: 'Ran ps | grep pg | wc' }];
    expect(runToMarkdown({ ...finished, steps })).toContain('- **Promote the replica**: Ran ps \\| grep pg \\| wc\n');
  });

  it('leaves out the notes section when no step has a note', () => {
    const report = runToMarkdown({ ...finished, steps: [worked] });
    expect(report).not.toContain('## Notes');
    expect(report).toContain('10:04 UTC |\n\n## Summary\n');
  });
});
