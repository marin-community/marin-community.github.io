---
title: "Mochi’s tool-format errors fell during training while agent scores stayed close to control"
date: 2026-12-12
tags: [modeling]
description: "During 50 updates of Mochi reinforcement learning, schema detections fell from 25.9 to 10.4 per 100 rollouts in the penalty run."
---

During 50 updates of Mochi reinforcement learning, schema detections fell from 25.9 to 10.4 per 100 rollouts in the penalty run. Its held-out agent score was 0.332 against 0.337 for the control. The test was too small to resolve that gap.

[Logbook #115](https://github.com/marin-community/marin-logbooks/issues/115) · [Logbook #105](https://github.com/marin-community/marin-logbooks/issues/105)

## Approach

We wanted to teach the model where a tool call went wrong. A checker examined the output for malformed structure, including calls inside unclosed reasoning and arguments that broke a tool’s schema. Failed responses could receive a penalty on the tokens tied to the error. Passing responses received none.

We compared the [penalty run](https://wandb.ai/marin-community/marin-rl/runs/a69484817c4d) with a [control](https://wandb.ai/marin-community/marin-rl/runs/aaa5829e5709) from the same training comparison. For each group of ten updates we counted detections across 512 responses per update. [Study record](https://github.com/marin-community/marin-logbooks/issues/115#issuecomment-7654727385)

## Results

Schema violations averaged 132.6 per step over steps 1–10 and 53.0 over steps 41–50. The control did not log those categories. A separate loop detector ran on both arms. Among failed responses its flag rate fell from 8.0% to 3.1% in the control and from 8.2% to 3.0% with penalties. Ordinary training could explain some of the improvement.

On the [held-out suite](https://github.com/marin-community/marin-logbooks/issues/115#issuecomment-7476056066), the penalty arm scored 0.380 on chat against 0.416 for control. The paired 95% interval for the difference was −0.069 to −0.004.

![Mean scores on matched evaluations. The paired 95% interval for the agent difference includes zero. The chat interval excludes it.](/assets/images/research-notes/penalty-transfer/figure.png)

*Mean scores on matched evaluations. The paired 95% interval for the agent difference includes zero. The chat interval excludes it. [Source data](https://github.com/marin-community/marin-logbooks/issues/115#issuecomment-7654727385)*

## Limitations

The six agent tests had just six to eight items each. Their paired interval for the difference spanned −0.167 to +0.116. To attribute the decline in schema violations to the penalty, we would need to run the same structural checker on control responses too.
