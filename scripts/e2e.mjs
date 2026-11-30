// npm run e2e: just the browser tests (needs a fresh `npm run build`).
import { execSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
for (const f of readdirSync('e2e').filter((f) => /^\d+-.*\.mjs$/.test(f)).sort()) execSync(`node e2e/${f}`, { stdio: 'inherit' });
