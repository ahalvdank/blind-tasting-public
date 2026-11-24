# Lessons (blind-tasting)

Rules learned the hard way that apply beyond a single workstream. Each has the date and what triggered it.

## Check worked examples against the option the user picked
When a user answers a multiple-choice question and adds worked examples, test the examples against the chosen option before recording the decision. On 2026-09-23 Andrew picked "one step between each level", but his scoring examples (truth Low, call Low+ = ½; truth Medium, call Low+ = 0) only fit a plus/minus scale. Recording the option as-is would have built the wrong scale.

## Test "suppress B after A" rules with A immediately followed by B
Any rule that suppresses one gesture during or after another needs a test of the two back to back. The spec's "no nose detection for 500 ms after a swirl ends" would have dropped a real sniff taken straight after swirling, which is exactly how people taste. It was caught only while writing the plan's tests (2026-09-23).

## Underdamped springs rise fast and settle slowly
In a spring model, the lighter, springier setting reaches the target sooner but rings longer before settling. Test rise time when you mean "responds faster", not settle time (2026-09-23, slosh physics).

## Assign aroma stage in the wine profile
An aroma can have different origins in different wine styles or varieties. The taxonomy may list several placements, but a specific wine profile assigns the aroma to only one stage. The M1 plan initially stored a single stage on each descriptor; Andrew clarified the rule on 2026-09-24.

## Check aroma photos at token size
Choose a subject a new taster can identify at the actual 256 px token size, and inspect the normalized contact sheet as a set. A relevant Commons search result can still show the wrong food, lose its subject during background removal, or clash with the rest of the set. Andrew flagged the first M1 batch on 2026-09-24; the revised batch is provisional pending a consistent redesign.

## Check a PR is still open before pushing more work to its branch
A PR can merge between your last look and your next push. Commits pushed after the merge sit on the branch, and nothing on `main` or in production shows they're missing. On 2026-09-29 PR #7 merged while the fault photos were being fetched; its three follow-up commits missed `main`, and production served faults with no photos until PR #8. Before pushing to a PR branch, run `gh pr view <n> --json state`, and open a new PR if it has merged.

## On a phone, ask which browser before debugging, and probe before fixing
Safari, the installed home-screen app, and the pop-up browser that opens when you tap a link inside another app are three different web views, and they composite WebGL and canvases differently. In September 2026 a black flash on tongue drags survived a plausible fix (turning off the iOS tap highlight) and turned out to happen only in the pop-up window, never in Safari. Desktop WebKit reproduced neither. When a bug shows only on the device, first ask where the page was opened; then ship switchable probes (`?probe=…`) and logging that locate the cause in one device session, rather than a "likely fixed" change that only the device can judge.
