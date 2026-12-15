import './styles.css';
import { renderHero } from './hero.js';
import { sheet } from './sheet.js';

// findings.json is produced by `npm run findings`. Globbing keeps the build
// working (with a notice) before the data pipeline has been run.
const found = import.meta.glob('../data/findings.json', { eager: true, import: 'default' });
const findings = Object.values(found)[0];

const app = document.getElementById('app');

if (!findings) {
  app.innerHTML = `<main><div class="prose"><p class="notice">No findings yet. Run <code>npm run data</code> to fetch HUD's data and compute the story.</p></div></main>`;
} else {
  app.append(renderHero(findings));
  const main = document.createElement('main');
  app.append(main);
  // Charts are added here one at a time as they're built.
  void sheet;
}
