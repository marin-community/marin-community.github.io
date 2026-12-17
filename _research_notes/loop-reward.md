---
title: "A 2B model matched our loop judge about as often as a 4B model"
date: 2026-12-17
tags: [modeling]
description: "On 27,078 held-out Mochi traces, three reward models agreed with the teacher on the sign of its score about 92% of the time."
---

On 27,078 held-out Mochi traces, three reward models agreed with the teacher on the sign of its score about 92% of the time. The 2B model had the lowest mean squared error, narrowly ahead of 4B.

[Logbook #130](https://github.com/marin-community/marin-logbooks/issues/130) · [Logbook #105](https://github.com/marin-community/marin-logbooks/issues/105) · [Logbook #115](https://github.com/marin-community/marin-logbooks/issues/115) · [Logbook #91](https://github.com/marin-community/marin-logbooks/issues/91)

## Approach

We wanted to score long agent interactions for loops, repeated tool calls and stalls. Our GLM-5.3-Flash judge gave a trace −1 if any criterion fired. A clean trace earned a positive score that grew with response length up to 32,768 tokens. This gives a student two jobs. It has to identify a flagged trace and estimate the reward for a clean one.

We fine-tuned [0.8B](https://huggingface.co/open-athena/loop-rubric-reward-qwen-0.8b-2026.12), [2B](https://huggingface.co/open-athena/loop-rubric-reward-qwen-2b-2026.12) and [4B](https://huggingface.co/open-athena/loop-rubric-reward-qwen-4b-2026.12) Qwen3.5 models for one epoch each. We used the same seed and optimizer schedule and held the evaluation traces fixed across sizes. [Study record](https://github.com/marin-community/marin-logbooks/blob/3d38ba4250f7f8e8d5d2ca6863bebe08bbda18cb/logbooks/130-loop-rubric-reward/notebook.md)

## Results

Mean squared error penalizes a large miss on the reward scale even if the sign is correct. It fell from 0.114907 at 0.8B to 0.111733 at 2B and rose slightly to 0.112981 at 4B. Sign agreement was 92.42%, 92.46% and 92.33% in increasing size order. We chose 2B for imitating the teacher on this mix.

Overall agreement hides the harder class. The 2B model recognized 95.29% of the traces the teacher called clean and only 76.58% of those it flagged. An application that needs to catch nearly every stall would face a much larger miss rate than the headline suggests.

![Average squared reward error on identical held-out traces. Lower is better. One fit per model size.](/assets/images/research-notes/loop-reward/figure.png)

*Average squared reward error on identical held-out traces. Lower is better. One fit per model size. [Source data](https://github.com/marin-community/marin-logbooks/blob/3d38ba4250f7f8e8d5d2ca6863bebe08bbda18cb/logbooks/130-loop-rubric-reward/notebook.md)*

## Limitations

The validation set came from a catalog of 25 runs. Tasks could recur across runs. The ranking varied by source, and we have one fit per size. A student can reproduce a teacher’s mistakes. This comparison does not measure agreement with human reviewers or the effect of using the scores in training.
