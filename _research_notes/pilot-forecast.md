---
title: "One recipe family drove most of the gain in Snowball loss forecasts"
date: 2026-12-17
tags: [modeling]
description: "Small models beat a simple average at forecasting Snowball’s loss after short fine-tuning pilots."
---

Small models beat a simple average at forecasting Snowball’s loss after short fine-tuning pilots. Five versions of one recipe supplied 87% of the improvement. On the other 15 recipes the average was closer.

[Logbook #125](https://github.com/marin-community/marin-logbooks/issues/125) · [Marin #11783](https://github.com/marin-community/marin/issues/11783) · [Marin #11858](https://github.com/marin-community/marin/issues/11858) · [Marin #12610](https://github.com/marin-community/marin/issues/12610) · [Marin #12677](https://github.com/marin-community/marin/issues/12677)

## Approach

We measured held-out loss after supervised fine-tuning divided by loss before it. A smaller ratio means more improvement. For each pilot we replayed the same 4,800 training rows in the same order on three smaller Snowflake models. We fit the trend across widths and extrapolated to Snowball without fitting on Snowball results.

For comparison, we predicted each recipe’s ratio by averaging the other measured Snowball ratios. That baseline needs previous large-model results. It tells us how much the small models add when we already know the usual range. [Study record](https://github.com/marin-community/marin-logbooks/blob/d86f0c8ac0ef004fedab00a624276a91b570dc47/logbooks/125-ladder-forecast/notebook.md)

## Results

We set aside one recipe because a small model ended with higher loss than it started with. Across the remaining 20 recipes, mean absolute error was 0.038 for the small models and 0.063 for the average. Five recipes varied the share of pretraining data mixed into the same control. Those five account for 87% of the total reduction in absolute error when we sum the savings recipe by recipe. Removing them and recomputing the baseline on the remaining group reversed the comparison, to 0.043 versus 0.031.

The decision we wanted to make was which recipe to run. The forecast’s favorite was also its biggest miss. It predicted a ratio of 0.397 and Snowball measured 0.550. The best measured recipe reached 0.531. A method that spots unusually poor runs can still put the wrong recipe first.

![Each pair compares errors on the same recipes. The second comparison excludes five variants of the control.](/assets/images/research-notes/pilot-forecast/figure.png)

*Each pair compares errors on the same recipes. The second comparison excludes five variants of the control. [Source data](https://github.com/marin-community/marin-logbooks/blob/d86f0c8ac0ef004fedab00a624276a91b570dc47/logbooks/125-ladder-forecast/notebook.md)*

## Limitations

We would use this setup to screen for large failures. Matching Snowball’s 32 rows per optimizer update as well as the row order showed promise, with errors of 0.025 for the forecast versus 0.038 for the average outside the control family. Only eight recipes supported that comparison. We have too little evidence to transfer the ranking to Mochi.
