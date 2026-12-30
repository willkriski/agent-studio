# Verification

Run `node --run test` from the repository root. The local reference run used Node.js 24.22.3. All **14 tests passed** with zero failures or skips. [Test source](../tests/review.test.mjs)

| Coverage | Tests |
| --- | ---: |
| Four levels of autonomy, stop conditions in every mode | 2 |
| Event priority, cooldowns, pause, stale controls | 2 |
| Concurrent reads, draft isolation, lease revocation, receipt identity, role binding | 4 |
| Complete review, missing decision, missing challenge | 3 |
| Release refusal, invalid measurements, merge targets and unresolved disputes | 3 |

The three CLI cases are reproducible from the README. Browser checks in Chromium exercised all four planning modes, the owner controls, three review outcomes, finding disclosure, agent dialogs and JSON export at widths of 320, 390, 768, 1024 and 1360 pixels. The checks used the generated HTML offline. No live model, hosting service or distributed scheduler was tested.

## Manual browser check

Open the built file, choose Goal-driven and then At limit. Confirm there is no assignment. Open the Review console. Select **QA specialist**, confirm the 116 ms observation and close the dialog. Expand the reviewer row to find the second-device test. Choose **Drop a finding** and verify that no partial decision is accepted. Choose **Skip a challenge** and verify that synthesis is disabled. Switch back and export a trace. The JSON should contain a hold, one used slot and no pending reservation.
