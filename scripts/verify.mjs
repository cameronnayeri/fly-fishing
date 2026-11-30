// npm run verify: the one gate every task must pass. Stops at the first failure.
import { execSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const steps = [
  ['typecheck', 'npx tsc --noEmit'],
  ['unit tests', 'npx vitest run'],
  ['build', 'npm run -s build'],
];
for (const f of readdirSync('e2e').filter((f) => /^\d+-.*\.mjs$/.test(f)).sort()) steps.push([`e2e ${f}`, `node e2e/${f}`]);

for (const [name, cmd] of steps) {
  process.stdout.write(`\n== ${name} ==\n`);
  try {
    execSync(cmd, { stdio: 'inherit' });
  } catch {
    console.error(`\nVERIFY FAILED at: ${name}`);
    process.exit(1);
  }
}
console.log('\nVERIFY PASSED');
