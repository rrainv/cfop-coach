# Coach: check-up, skill profile, adaptive Today

Approved 2026-12-22 ("Sounds right, go"). Goal assumed: faster 3x3 solves while still learning OLL.

## Why
The app had no evidence about the solver: no recorded drills, only imported total times and self-rated case marks.

## Rules
- Fixed, inspectable rules. No AI service. No smart cube; video is not used.
- Every attempt is the same: apply a scramble, Space, solve that part, Space, say whether it worked. Real cube.
- Skills: cross, F2L pair, OLL, PLL. Full-solve level comes from the solve history.
- Goal = the next multiple of 5 s below the median of the latest 50 3x3 solves (25 s if there are none).
- Targets are shares of the goal (rule of thumb): cross 12%, one pair 12.5%, OLL 11%, PLL 14%.
- A skill's number is the median of its last 12 successful attempts. Confidence: none 0, rough 1-4, measured 5+ attempts.
- Cost per solve = (expected time - target) x how often it happens (pair: 4). For OLL/PLL the expected time mixes the
  measured time (known cases, weighted by probability) with the two-look fallback (unknown cases).
- A failed attempt counts as 1.5x the target-or-median when the skill's success rate is below 100%.
- Check-up: 5 cross, 6 pairs, 6 OLL, 6 PLL (known or learning cases only). Fewer if there are not enough cases.
- Today: about 16 attempts, split by cost, at least 2 per skill that has any; due/shaky/confused/new cases come first.
  A missed item returns once, later in the same session. Each item says why it is there.

## Approaches considered
1. Separate skill rounds with a real cube (picked): measures what it claims to, needs no new hardware.
2. Screen-only quizzes: quicker, but says nothing about cross or F2L.
3. Video analysis: cannot read the user's footage yet.

## Later
Lessons (F2L first), then blindfolded (M2) lessons, other puzzles.
