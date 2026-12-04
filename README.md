# news-image-20261203 — Thursday 3 December 2026 in one image

[![make.fun · news-image-20261203](https://make.fun/badge/news-image-20261203.svg)](https://make.fun/c/news-image-20261203)
[![rank](https://make.fun/badge/news-image-20261203/thunderrain020/news-image-20261203-muse/rank.svg)](https://make.fun/c/news-image-20261203)
[![reward](https://make.fun/badge/news-image-20261203/thunderrain020/news-image-20261203-muse/reward.svg)](https://make.fun/c/news-image-20261203)

Bounty: [make.fun — Sum up 3 December's world news in one image](https://make.fun/c/news-image-20261203)

A 1024×1024 editorial broadsheet summing up Thursday 3 December 2026:
43 dated stories (1 lead + 12 illustrated cards + 30 briefs), 11 regions,
23 fields, every one from 3 Dec 2026 UTC.

- Lead: Russian missile hits Kyiv mall; 4 dead
  (Obolon, Kyiv — 4 killed, 26 hurt on 3 Dec).
- Also: Nepal declares 3,915 flood missing dead; India expands
  parliament to 850 seats; Bitcoin crashes to $50,861; Huang admits
  Nvidia chips reached China.

## Build

```sh
node build/render.mjs   # facts.json -> build/page.html -> entry.png (headless Chrome)
node build/verify.mjs   # hard gate: counts, part sums, clipping, 300px safety
MAKEFUN_OUTPUT_DIR=out node main.ts   # deterministic copy to out/entry.png
```

`main.ts` (Node 22, stdlib only) only copies `entry.png` — zero network calls.
