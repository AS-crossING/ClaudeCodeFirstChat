import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chartSVG } from '../chart.js';

test('chartSVG: empty state renders scaffold + hint', () => {
  const svg = chartSVG({ points: [] });
  assert.match(svg, /^<svg /);
  assert.match(svg, /Log a session/);
});
test('chartSVG: renders one circle per point plus polyline', () => {
  const svg = chartSVG({ points: [{ week: 1, value: 65 }, { week: 2, value: 68.3 }] });
  assert.equal((svg.match(/<circle /g) || []).length, 2);
  assert.match(svg, /<polyline /);
  assert.match(svg, /#2E6DA8/);
});
test('chartSVG: single point still renders (no polyline needed)', () => {
  const svg = chartSVG({ points: [{ week: 1, value: 65 }] });
  assert.equal((svg.match(/<circle /g) || []).length, 1);
  assert.doesNotMatch(svg, /NaN/);
});
test('chartSVG: y domain padding keeps flat series off the edges', () => {
  const svg = chartSVG({ points: [{ week: 1, value: 70 }, { week: 2, value: 70 }] });
  assert.doesNotMatch(svg, /NaN|Infinity/);
});
test('chartSVG: week 8 label uses brass-deep', () => {
  assert.match(chartSVG({ points: [{ week: 1, value: 65 }] }), /#8A6D14/);
});
test('chartSVG: an <img> payload as unit is escaped, not emitted raw', () => {
  const payload = '<img src=x onerror=alert(1)>';
  const svg = chartSVG({ points: [{ week: 1, value: 65 }], unit: payload });
  assert.doesNotMatch(svg, /<img/);
  assert.match(svg, /&lt;img/);
});
test('chartSVG: validated palette colors are exact', () => {
  const svg = chartSVG({ points: [{ week: 1, value: 65 }, { week: 3, value: 68 }] });
  assert.match(svg, /viewBox="0 0 342 200/);
  assert.match(svg, /#2E6DA8/); // tide series
  assert.match(svg, /#FFFFFF/); // marker ring
  assert.match(svg, /#8A6D14/); // week-8 tick
  assert.match(svg, /#5C6B76/); // logged-week ink
  assert.match(svg, /#A9B4BC/); // future-week ink
});
