# news-image-20261203 — Thursday 3 December 2026 in one image

A 1024×1024 editorial broadsheet summing up Thursday 3 December 2026:
42 dated stories (1 lead + 12 illustrated cards + 29 briefs), 11 regions,
22 fields, every one from 3 Dec 2026 UTC.

- Lead: Nepal declares 3,915 missing in the August floods dead
  (3,292 Nepali + 623 foreign nationals; toll now 5,366).
- Also: India expands parliament to 850 seats, Kyiv mall strike kills 4,
  Bitcoin crashes to $50,861, Huang admits Nvidia chips reached China.

## Build

```sh
node build/render.mjs   # facts.json -> build/page.html -> entry.png (headless Chrome)
node build/verify.mjs   # hard gate: counts, part sums, clipping, 300px safety
MAKEFUN_OUTPUT_DIR=out node main.ts   # deterministic copy to out/entry.png
```

`main.ts` (Node 22, stdlib only) only copies `entry.png` — zero network calls.
