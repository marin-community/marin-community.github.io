---
title: "Waiting for rollouts changed our estimate of learner utilization"
date: 2026-12-17
tags: [engineering]
description: "In a 192-GB200 Mochi run, the learner spent 12.55% of step time updating weights when we excluded evaluation."
---

In a 192-GB200 Mochi run, the learner spent 12.55% of step time updating weights when we excluded evaluation. Counting the wait for outstanding responses before evaluation brought that share down to 9.28%. Both figures describe the same updates.

[Logbook #140](https://github.com/marin-community/marin-logbooks/issues/140) · [Marin #13395](https://github.com/marin-community/marin/issues/13395) · [Marin #13305](https://github.com/marin-community/marin/issues/13305)

## Approach

In asynchronous reinforcement learning, one set of GPUs generates responses while another trains on completed groups. We wanted to know whether faster generation could keep the learner busy half the time. The control used 64 GPUs for learning and 128 for rollouts. We measured steps 2 through 20 to leave out startup.

Our evaluation timer started while training responses were still in flight. We waited for those requests to finish before evaluating the policy. Subtracting the whole timer removed that wait from the training budget. We reconstructed the clock with just that wait, called the drain, added back. [Study record](https://github.com/marin-community/marin-logbooks/blob/d441fa1fc665b4aa5d90bc64ceb439ac276021f5/logbooks/140-mochi-levanter/notebook.md)

## Results

The synchronized updates occupied about 269 seconds. Excluding evaluation left 2,140 seconds in the denominator. The two drains added 753 seconds. Including all evaluation work brought elapsed step time to 3,608 seconds and the update share to 7.44%.

Subtracting the 1,685 seconds spent waiting for training batches from the 2,893 seconds that include drains leaves about 1,208 seconds. Even with that entire batch wait gone, the update share would reach only 22.24% if the drains and other costs stayed fixed. That calculation changed what we needed to measure before adding more generation hardware.

![Three denominators for steps 2–20 of the same Mochi control. The synchronized update time stays fixed.](/assets/images/research-notes/rollout-drain/figure.png)

*Three denominators for steps 2–20 of the same Mochi control. The synchronized update time stays fixed. [Source data](https://github.com/marin-community/marin-logbooks/blob/d441fa1fc665b4aa5d90bc64ceb439ac276021f5/logbooks/140-mochi-levanter/notebook.md)*

## Limitations

This fraction measures time spent in synchronized updates. It says little about GPU activity inside an update. Evaluation frequency changes how often the drain occurs, and we did not measure how much of it a different scheduler could avoid.
