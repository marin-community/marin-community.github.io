---
title: "Snowball’s math scores depended on which synthetic traces it saw"
date: 2026-12-16
tags: [data]
description: "After fine-tuning Snowball on 3,162 synthetic traces, a seven-source mix and a software-only set scored almost identically on IMO-AnswerBench."
---

After fine-tuning Snowball on 3,162 synthetic traces, a seven-source mix and a software-only set scored almost identically on IMO-AnswerBench. On IMO-ProofBench the mixed run scored 31.26% and the software run scored 18.96%. Both trailed the starting checkpoint on both tests.

[Logbook #134](https://github.com/marin-community/marin-logbooks/issues/134) · [Marin #10197](https://github.com/marin-community/marin/issues/10197)

## Approach

We started from the October Snowball checkpoint and used the same supervised fine-tuning recipe with two selections from [DeepSeek synthetic traces](https://huggingface.co/datasets/ricdomolm/deepseek-synthetic/blob/68135eb233746d430197a9cc2da295a4e4409857/README.md). One selection contained only DeepSWE software examples. The other pooled seven sources, including material built around both math benchmarks.

A trace records a model’s attempt at a task, including intermediate steps. We compared runs with equal trace counts. We compared mean scores over graded attempts. We scored answers on 399 problems with four attempts each and proofs on 60 problems with eight attempts each. Separating those outcomes lets us see a difference that an answer-only evaluation would miss. [Study record](https://github.com/marin-community/marin-logbooks/blob/9fe447cf63b74235310df5f48ed94cb9556b1189/logbooks/134-snowball-sft-scaling/notebook.md)

## Results

The October checkpoint scored 64.29% on answers and 33.10% on proofs. At 3,162 traces, the pooled and software runs scored 46.74% and 46.55% on answers. Their proof scores differed by 12.30 points.

The pooled run with 91,630 traces reached 82.02% on answers and 60.27% on proofs. That run had far more training data. The software-only set stopped at 6,177 traces, so we cannot make the same comparison at the largest size. [Final evaluation table](https://github.com/marin-community/marin-logbooks/issues/134#issuecomment-7779331024)

![Scores at equal trace counts. The pooled training set includes sources aligned with both evaluations.](/assets/images/research-notes/synthetic-traces/figure.png)

*Scores at equal trace counts. The pooled training set includes sources aligned with both evaluations. [Source data](https://github.com/marin-community/marin-logbooks/blob/9fe447cf63b74235310df5f48ed94cb9556b1189/logbooks/134-snowball-sft-scaling/notebook.md)*

## Limitations

We have no independent check of test-item overlap. The mix changes both the diversity of sources and their alignment with the tests. Equal trace counts can also contain different numbers of tokens. These runs cannot tell us whether unrelated tasks benefit from a broader mix or whether the math examples account for the gap.
