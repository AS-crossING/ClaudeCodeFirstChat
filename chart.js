// Pure SVG string builder — no DOM, testable in node.
const X0 = 34, X1 = 334, Y0 = 166, Y1 = 12; // plot corners in a 342x200 viewBox

// This module must not trust its caller: `unit` lands directly in the SVG
// string that app.js assigns via innerHTML, so it gets its own escape here
// rather than relying on callers to have escaped it first.
const escUnit = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function chartSVG({ points = [], totalWeeks = 8, unit = 'kg', highlightLast = true } = {}) {
  unit = escUnit(unit);
  const parts = [];
  const x = w => X0 + (X1 - X0) * (w - 1) / ((totalWeeks - 1) || 1);

  let lo = 0, hi = 1, y = () => (Y0 + Y1) / 2;
  if (points.length) {
    const vals = points.map(p => p.value);
    const span = Math.max(4, (Math.max(...vals) - Math.min(...vals)) * 1.6);
    const mid = (Math.max(...vals) + Math.min(...vals)) / 2;
    lo = Math.floor(mid - span / 2); hi = Math.ceil(mid + span / 2);
    y = v => Y0 - (v - lo) / (hi - lo) * (Y0 - Y1);
  }

  parts.push(`<svg viewBox="0 0 342 200" width="100%" role="img" aria-label="progress chart">`);
  for (const [v, op] of [[lo, .14], [(lo + hi) / 2, .07], [hi, .07]]) {
    parts.push(`<line x1="${X0 - 4}" y1="${y(v).toFixed(1)}" x2="${X1}" y2="${y(v).toFixed(1)}" stroke="rgba(237,230,220,${op})"/>`);
    if (points.length) parts.push(`<text x="${X0 - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#9A8F82">${Math.round(v)}</text>`);
  }
  if (!points.length) {
    parts.push(`<text x="171" y="95" text-anchor="middle" font-size="12" fill="#9A8F82">Log a session to see progress</text>`);
  } else {
    if (points.length > 1)
      parts.push(`<polyline points="${points.map(p => `${x(p.week).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')}" fill="none" stroke="#D26E42" stroke-width="2"/>`);
    points.forEach((p, i) => {
      const last = highlightLast && i === points.length - 1;
      parts.push(`<circle cx="${x(p.week).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="${last ? 5.5 : 4.5}" fill="#D26E42" stroke="#26211D" stroke-width="2"/>`);
      if (last) parts.push(`<text x="${x(p.week).toFixed(1)}" y="${(y(p.value) - 12).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#EDE6DC">${p.value} ${unit}</text>`);
    });
  }
  const loggedWeeks = new Set(points.map(p => p.week));
  for (let w = 1; w <= totalWeeks; w++) {
    const fill = w === totalWeeks ? '#D9A441' : loggedWeeks.has(w) ? '#9A8F82' : '#5C554D';
    parts.push(`<text x="${x(w).toFixed(1)}" y="183" text-anchor="middle" font-size="10" fill="${fill}">${w === 1 ? 'wk 1' : w}</text>`);
  }
  parts.push('</svg>');
  return parts.join('');
}
