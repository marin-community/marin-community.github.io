---
title: "Held-out loss was a weaker guide among lower-loss Snowball runs"
date: 2026-12-11
tags: [modeling]
description: "Across 32 Snowball supervised fine-tuning runs, held-out loss and Micro210 accuracy had a Pearson correlation of −0.87."
---

Across 32 Snowball supervised fine-tuning runs, held-out loss and Micro210 accuracy had a Pearson correlation of −0.87. Among the 24 runs with loss below 0.60, it fell in magnitude to −0.47.

[Logbook #121](https://github.com/marin-community/marin-logbooks/issues/121) · [Marin #11783](https://github.com/marin-community/marin/issues/11783) · [Marin #11858](https://github.com/marin-community/marin/issues/11858) · [Marin #12610](https://github.com/marin-community/marin/issues/12610) · [Marin #12677](https://github.com/marin-community/marin/issues/12677) · [Marin #12772](https://github.com/marin-community/marin/issues/12772)

## Approach

We needed a way to screen training changes before running a full suite of downstream tasks. Held-out loss measures how well a checkpoint predicts tokens in fine-tuning examples it did not train on. Micro210 measures accuracy on a small collection of downstream questions. A negative correlation means checkpoints with lower loss tend to answer more questions correctly.

We matched checkpoints from 150-update and 500-update experiments to two Micro210 evaluations each. Each evaluation gives equal weight to 14 task sources. We first looked at all checkpoints. Then we restricted the comparison to the part of the range where we would actually be deciding between promising runs. [Study record](https://github.com/marin-community/marin-logbooks/blob/4532f00a5d9c8cba75b5037729c6c89f05a81c89/logbooks/121-sft-loss-vs-evals/notebook.md)

## Results

Several high-loss runs with the MuonH optimizer accounted for much of the overall trend. Within the lower-loss group, the relationship still varied by task. TriviaQA had a correlation of −0.66 and MMLU-Pro −0.57. The code benchmarks MBPP+ and HumanEval+ showed little trend.

That distinction matters for a team choosing a coding model. An aggregate validation score can flag a bad training run while giving little guidance about which of two plausible checkpoints will write better code.

![Absolute Pearson correlations with Micro210 accuracy. Both are negative. The second group is a subset of the first.](/assets/images/research-notes/loss-screen/figure.png)

*Absolute Pearson correlations with Micro210 accuracy. Both are negative. The second group is a subset of the first. [Source data](https://github.com/marin-community/marin-logbooks/blob/4532f00a5d9c8cba75b5037729c6c89f05a81c89/logbooks/121-sft-loss-vs-evals/notebook.md)*

## Limitations

Selecting a narrower range can itself weaken a correlation. The 0.60 cutoff describes these runs and their evaluation mix. It provides no universal threshold. We would use loss to screen widely separated runs and compare finalists on the tasks that motivated the change.
