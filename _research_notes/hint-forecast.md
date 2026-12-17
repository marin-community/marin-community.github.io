---
title: "Hinted math scores predicted Mochi accuracy closely and missed Snowball"
date: 2026-12-17
tags: [modeling]
description: "In a retrospective check on OlympiadBench, a curve fitted to partially masked hints predicted 43.3% accuracy for fine-tuned Mochi, which scored 41.9%."
---

In a retrospective check on OlympiadBench, a curve fitted to partially masked hints predicted 43.3% accuracy for fine-tuned Mochi, which scored 41.9%. For fine-tuned Snowball it forecast 7.2%. Snowball scored 44.3%, far outside the fitted interval.

[Logbook #67](https://github.com/marin-community/marin-logbooks/issues/67) · [Logbook #144](https://github.com/marin-community/marin-logbooks/issues/144) · [Marin #9541](https://github.com/marin-community/marin/issues/9541)

## Approach

Small models rarely solve these math problems unaided, so their scores give us little information about how accuracy changes with model size. We gave them reference solutions with different fractions of the words hidden. We then fit accuracy as a function of training compute and the fraction of the solution shown. To predict a larger model’s score, we set the hint fraction to zero at its compute budget.

We fit four smaller Mochiko models for Mochi and three Snowflake models for Snowball. All had undergone supervised fine-tuning. We used the same masking protocol for both families.

What does a strong hint measure? We followed the masking convention used for GSM8K in [Hinted Scaling Laws](https://arxiv.org/abs/2611.02270). It hides random words without first removing the answer, so the result can remain visible in the solution. In a [separate OlympiadBench check](https://github.com/marin-community/marin-logbooks/blob/010803c9238de1297f58fb5c369938ad116509a0/logbooks/144-leak-free-hinted-olympiadbench/notebook.md), removing the answer text from full hints cut accuracy by about 40 percentage points on two other checkpoints. We kept the original masking protocol for these forecasts. The redaction test tells us how much the prompt can help. It cannot explain why the two forecasts differed. [Study record](https://github.com/marin-community/marin-logbooks/blob/1d666bdefeed9008d65a1036b6cfb6ea5d408524/logbooks/67-hinted-scaling-laws/notebook.md)

## Results

For Mochi, the 90% forecast interval ran from 38.7% to 48.8%. For Snowball it ran from 6.0% to 8.4%. Even the largest of the three Snowflake models scored only 1.5% unaided. Adding that model to the two narrower ones still left the forecast far below the observation.

A separate fit to Snowflake scores without hints gave 36.5%. Its interval covered 14.3% to 100%, so it offered little precision. On these models the tighter interval gave us much less warning about the size of the miss.

![Forecasts from four Mochiko and three Snowflake checkpoints. Whiskers show the 90% intervals of 38.7–48.8% and 6.0–8.4%, respectively.](/assets/images/research-notes/hint-forecast/figure.png)

*Forecasts from four Mochiko and three Snowflake checkpoints. Whiskers show the 90% intervals of 38.7–48.8% and 6.0–8.4%, respectively. [Source data](https://github.com/marin-community/marin-logbooks/blob/1d666bdefeed9008d65a1036b6cfb6ea5d408524/logbooks/67-hinted-scaling-laws/notebook.md)*

## Limitations

We resampled math problems to estimate uncertainty. The intervals omit variation across training seeds. These are two checks against known large-model results. Model family and the range covered by the smaller models changed together. The comparison gives no reason to expect a narrow fitted interval to cover a new family. We would check a held-out model from that family before relying on the forecast.
