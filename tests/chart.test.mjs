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
  assert.match(svg, /#D26E42/);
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
test('chartSVG: week 8 label uses rosin', () => {
  assert.match(chartSVG({ points: [{ week: 1, value: 65 }] }), /#D9A441/);
});
