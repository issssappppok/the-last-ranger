// Puts the finished game (dist/index.html, made by `npm run build` one folder up) into the app.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), from = join(here, '..', 'dist', 'index.html'), to = join(here, 'game', 'index.html');
if (!existsSync(from)) { console.error('There is no dist/index.html yet. One folder up: npm install && npm run build'); process.exit(1); }
mkdirSync(dirname(to), { recursive: true }); copyFileSync(from, to); console.log('desktop/game/index.html', createHash('sha256').update(readFileSync(to)).digest('hex').slice(0, 16));
