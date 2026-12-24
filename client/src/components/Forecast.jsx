import { useState } from 'react';

const READY_AT = 70;
const W = 560;
const H = 190;
const PAD = { left: 34, right: 40, top: 12, bottom: 26 };
const LAST_DAY = 120;

const x = (day) => PAD.left + (day / LAST_DAY) * (W - PAD.left - PAD.right);
const y = (score) => PAD.top + (1 - score / 100) * (H - PAD.top - PAD.bottom);
const toPath = (points, fx, fy) => points.map((p, i) => `${i ? 'L' : 'M'}${fx(p.day)},${fy(p.score)}`).join('');

/** Tiny version for lists: the shape only, the number sits beside it. */
export function Sparkline({ points }) {
  const path = toPath(points, (d) => 2 + (d / LAST_DAY) * 92, (s) => 26 - (s / 100) * 24);
  return (
    <svg className="spark" viewBox="0 0 96 28" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

export function Forecast({ points }) {
  const [active, setActive] = useState(null);
  const shown = active === null ? null : points[active];
  const last = points.at(-1);

  const pick = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const day = (((event.clientX - box.left) / box.width) * W - PAD.left) / (W - PAD.left - PAD.right) * LAST_DAY;
    setActive(Math.min(points.length - 1, Math.max(0, Math.round(day / 10))));
  };
  const onKeyDown = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((i) => Math.min(points.length - 1, Math.max(0, (i ?? 0) + step)));
  };

  return (
    <figure className="forecast">
      <figcaption>Confidence over the next 120 days if nobody runs it</figcaption>
      <div className="plot">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          tabIndex={0}
          role="img"
          aria-label={`Confidence goes from ${points[0].score} today to ${last.score} in 120 days. Use the arrow keys to read values.`}
          onPointerMove={pick}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((i) => i ?? 0)}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
        >
          {[0, 50, 100].map((tick) => (
            <g key={tick}>
              <line className="grid" x1={PAD.left} x2={W - PAD.right} y1={y(tick)} y2={y(tick)} />
              <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end">{tick}</text>
            </g>
          ))}
          {[0, 30, 60, 90, 120].map((day) => (
            <text key={day} x={x(day)} y={H - 6} textAnchor="middle">{day === 0 ? 'Today' : `${day}d`}</text>
          ))}
          <line className="threshold" x1={PAD.left} x2={W - PAD.right} y1={y(READY_AT)} y2={y(READY_AT)} />
          <text x={W - PAD.right} y={y(READY_AT) - 6} textAnchor="end">Ready: {READY_AT}</text>
          <path className="area" d={`${toPath(points, x, y)}L${x(LAST_DAY)},${y(0)}L${x(0)},${y(0)}Z`} />
          <path className="line" d={toPath(points, x, y)} />
          {shown && <line className="crosshair" x1={x(shown.day)} x2={x(shown.day)} y1={PAD.top} y2={y(0)} />}
          <circle className="dot" cx={x((shown ?? last).day)} cy={y((shown ?? last).score)} r="5" />
          {!shown && <text className="end-label" x={x(LAST_DAY) + 10} y={y(last.score) + 4}>{last.score}</text>}
        </svg>
        {shown && (
          <div className="tooltip" style={{ left: `${(x(shown.day) / W) * 100}%` }} aria-live="polite">
            <strong>{shown.score}</strong> {shown.day === 0 ? 'today' : `in ${shown.day} days`}
          </div>
        )}
      </div>
      <details>
        <summary>View as table</summary>
        <table>
          <thead><tr><th>Days from now</th><th>Confidence</th></tr></thead>
          <tbody>{points.map((p) => <tr key={p.day}><td>{p.day}</td><td>{p.score}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
