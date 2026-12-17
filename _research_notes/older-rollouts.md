---
title: "Allowing older Mochi rollouts raised training throughput"
date: 2026-12-17
tags: [engineering]
description: "Letting Mochi use responses up to 16 policy updates old instead of eight raised steady training throughput from 15,074 to 19,363 tokens per second on three racks."
---

Letting Mochi use responses up to 16 policy updates old instead of eight raised steady training throughput from 15,074 to 19,363 tokens per second on three racks. We could not tell which limit produced better learning.

[Logbook #142](https://github.com/marin-community/marin-logbooks/issues/142) · [Logbook #140](https://github.com/marin-community/marin-logbooks/issues/140) · [Marin #13395](https://github.com/marin-community/marin/issues/13395)

## Approach

In our reinforcement learning runs, eight responses to one prompt travel together. A slow response can delay the whole group. We let another finished group from the same task family fill its place. The slow group can join a later update if its generating policy is still recent enough.

We measured age in model updates between generation and training. Older responses can come from a policy that assigns very different probabilities to the same actions, which can distort the update. Both runs allowed eight batches of outstanding work and used the same five single-turn task families for 32 updates. Neither used the optional score adjustment. We excluded the first update when measuring steady throughput. [Study record](https://github.com/marin-community/marin-logbooks/blob/6f18bc185a767a364d72f5d3d7ed0d78e7118d5d/logbooks/142-mochi-refill/notebook.md)

## Results

The shorter limit expired 239 attempts including retries. The longer limit expired none. Time spent waiting fell from 70.0% to 63.9%.

The faster run could have drawn easier prompts. We checked the 908 prompts shared by both runs after warmup. We counted only normally graded responses whose reward differed enough from the group baseline to give a nonzero training signal. Dividing by the entire training time after warmup, the rate rose from 4,742 to 5,630 such tokens per second. The responses themselves could still differ.

![The second pair (¹) counts only graded tokens with nonzero advantage on shared prompts. Each limit ran once.](/assets/images/research-notes/older-rollouts/figure.png)

*The second pair (¹) counts only graded tokens with nonzero advantage on shared prompts. Each limit ran once. [Source data](https://github.com/marin-community/marin-logbooks/blob/6f18bc185a767a364d72f5d3d7ed0d78e7118d5d/logbooks/142-mochi-refill/notebook.md)*

## Limitations

The longer-limit run started 8.12 evaluation points ahead. At equal training token counts its gain was 5.82 points smaller, with a paired 95% interval from −16.72 to +4.92 points. We interpolated scores at 36.26 million training tokens and resampled tasks within each family. That interval leaves out variation across training runs. One run per condition leaves substantial uncertainty. We chose 16 provisionally for throughput on these tasks. Mixed workloads and larger clusters remain untested.
