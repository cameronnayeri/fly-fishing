// Renames the single-file build to play/fly-game.html (SPEC 12: double-click to play).
import { existsSync, renameSync, rmSync, readdirSync } from 'node:fs';
if (existsSync('play/index.html')) renameSync('play/index.html', 'play/fly-game.html');
// Anything else Vite copied from public/ (music) is not needed by the double-click build.
for (const f of readdirSync('play')) if (f !== 'fly-game.html') rmSync('play/' + f, { recursive: true, force: true });
console.log('built play/fly-game.html');
