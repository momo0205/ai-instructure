# Super-agent Replay Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task. The checklist tracks validation.

**Goal:** Generate an inspectable trace for five scenarios in the pinned upstream Runtime.

**Architecture:** A Node entry point prepares a temporary checkout, appends a test case to the pinned fixture suite, and emits the resulting trace after a successful run. The test case calls the real Runtime and projects records from its SQLite store and fixture deliveries.

**Tech Stack:** Node.js, Git, pnpm, Vitest, SQLite.

- [x] Add `03-research/superagent-replay/replay.test.mjs` and run `node --test 03-research/superagent-replay/replay.test.mjs`. It should fail while the replay entry point is missing.
- [x] Implement `run.mjs` and `replay.fixture.ts` in the same folder. Run the test again and check that the observed, explicit, auto, follow-up and restart records satisfy the design.
- [x] Run `node 03-research/superagent-replay/run.mjs` from the worktree root. Save the real output as `example-trace.json`, then describe the commands and evidence in the sample README and register it in `projects.yaml`.
