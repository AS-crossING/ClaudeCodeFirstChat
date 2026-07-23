import { createStore } from './store.js';

export const todayISO = () => new Date().toISOString().slice(0, 10);
export const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const store = createStore(localStorage);
let state;
try { state = store.load(todayISO()); }
catch (e) {
  document.getElementById('view').innerHTML =
    `<div class="card"><p class="note">Saved data is from a newer app version. Refresh after updating; nothing was changed.</p></div>`;
  throw e;
}
const ui = { view: 'today', exerciseId: 'back-squat', metric: 'e1rm' };
export const save = () => {
  let broken = false;
  try { store.save(state); }
  catch { broken = true; } // storage full/unavailable — app keeps working from memory
  document.getElementById('storage-warning').hidden = !broken;
};
export { state, ui, store };

const views = {
  today: () => `<div class="vhead"><h2>Today</h2></div><div class="card"><p class="note">Coming in Task 7.</p></div>`,
  progress: () => `<div class="vhead"><h2>Progress</h2></div><div class="card"><p class="note">Coming in Task 8.</p></div>`,
  program: () => `<div class="vhead"><h2>Program</h2></div><div class="card"><p class="note">Coming in Task 9.</p></div>`,
  settings: () => `<div class="vhead"><h2>Settings</h2></div><div class="card"><p class="note">Coming in Task 10.</p></div>`,
};

export function render() {
  document.getElementById('view').innerHTML = views[ui.view]();
  document.querySelectorAll('.tab').forEach(t => {
    const active = t.dataset.view === ui.view;
    t.classList.toggle('on', active);
    t.setAttribute('aria-current', active ? 'page' : 'false');
  });
}
document.querySelector('.tabs').addEventListener('click', e => {
  const tab = e.target.closest('.tab');
  if (tab) { ui.view = tab.dataset.view; render(); }
});
render();
