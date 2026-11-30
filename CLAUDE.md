# CLAUDE.md: standing rules for every session

You are building a fly fishing game for Cameron. He is a designer, not a programmer.
He plays every build and steers by feel. Keep the code simple, commented where it is
not obvious, and self-checking.

## Read first, every session
1. SPEC.md: what the game is. The source of truth.
2. PLAN.md: the task list. Work on the first unticked task.
3. PROGRESS.md: what earlier sessions did and any open problems.

## Hard rules
- Build only what PLAN.md lists. The "Out" list in SPEC.md section 13 is binding. If
  something seems missing or a good idea comes up, write it in QUESTIONS.md and keep
  going. Do not add it.
- Stop at every GATE in PLAN.md. At a gate: make sure the build is playable, write what
  to try under "For Cameron" in PROGRESS.md, then stop and wait for his notes. Never
  start the next step on your own.
- Never edit SPEC.md. If something in it is unclear, wrong or impossible, write the
  question in QUESTIONS.md, pick the most reasonable reading, note it in PROGRESS.md.
- Only the dependencies listed in PLAN.md 0.1.
- Never tick a PLAN.md box unless `npm run verify` passes and the task's "Done when" is met.
- Never skip, delete or weaken a test to get green. Fix the code.
- Commit after every ticked task: `S<step>.<task>: <what changed>`. Push after every commit.
- No generated art of any kind in Step 1. The graybox is flat shapes and plain colors.
- No API keys in the repo or in any file, ever.

## Feel rules
- This game lives or dies on feel. A task is not done when it works; it is done when the
  "Done when" line is met, and that line usually names something a player can feel.
- Every number that affects feel (timing windows, speeds, BPM, sizes, wrap counts) lives
  in `src/tuning.ts` with a one-line comment. No magic numbers in scene code.
- The audio clock is the only clock for casting and fighting. Never judge timing from
  frame time or `performance.now()` alone. See SPEC.md section 10.
- Every scene can be opened directly (`?scene=fight`, `?scene=cast`, `?scene=tying`) so
  Cameron can try one part without playing through the others.

## Code layout
- `src/core/` beat clock, input, save, scene switching, the low-res render target.
- `src/tying/` the studio: tools, steps, grader.
- `src/river/` the river scene, casting, drift, hookset.
- `src/fight/` pattern generator, notes, judge, hook-hold meter.
- `src/data/` flies, fish, tracks. Plain data, no logic.
- `src/tuning.ts` every feel number.
- `tests/` unit tests. `e2e/` browser tests. `scripts/` verify helpers.
- Logic that can be pure (clock math, pattern generation, judging, grading) is pure and
  seeded, with no DOM, so it can be unit tested.
