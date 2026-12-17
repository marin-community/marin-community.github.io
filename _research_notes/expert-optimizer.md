---
title: "Adam lowered Snowball’s training loss while held-out loss rose"
date: 2026-12-17
tags: [modeling]
description: "In Snowball’s Exp7 supervised fine-tuning run, Adam fit the training examples better than MuonH on the expert weights."
---

In Snowball’s Exp7 supervised fine-tuning run, Adam fit the training examples better than MuonH on the expert weights. The ordering reversed on held-out examples. The small chat evaluation could not settle which checkpoint to use.

[Logbook #128](https://github.com/marin-community/marin-logbooks/issues/128) · [Marin #12610](https://github.com/marin-community/marin/issues/12610) · [Marin #11337](https://github.com/marin-community/marin/issues/11337)

## Approach

A mixture-of-experts model routes each token to a subset of its feed-forward networks. Our seventh training recipe used the MuonH matrix optimizer on those networks’ weight matrices. We tried [an Adam preset](https://github.com/marin-community/marin/pull/12914) for those weights while keeping the rest of the recipe fixed.

Both runs started at the same checkpoint and trained for 1,680 updates on the V10.1 training data mixture across 32 H100 nodes. Only assistant tokens contributed to the training loss. We compared the last 20 training updates and the final held-out evaluation separately. [Study record](https://github.com/marin-community/marin-logbooks/blob/3b2b1e0fbabf4778ece4bf34af53820d77f4de0d/logbooks/128-exp7-adam-expert-banks/notebook.md)

## Results

Over the final 20 updates, training loss averaged 0.622 for [MuonH](https://wandb.ai/marin-community/marin-long-loop/runs/exp7-262k-32node-2026.12.04-8d8d268fc3b9) and 0.553 for [Adam](https://wandb.ai/marin-community/marin-long-loop/runs/exp7-adam-banks-262k-32node-2026.12.04-fab83829a549). Held-out loss finished at 0.462 and 0.492 respectively. Adam’s held-out loss rose from 0.458 at step 499 to 0.492 at step 1,679 while training loss kept falling. MuonH stayed near 0.46 on held-out data.

Adam led on seven of eleven scored chat evaluations. With only 30 to 100 items per evaluation, the comparison was imprecise. At 30 items the study estimates a typical 95% interval extending about 0.25 in either direction around the score gap.

![Mean training loss over 20 updates and final held-out loss at update index 1,679. Each optimizer ran once.](/assets/images/research-notes/expert-optimizer/figure.png)

*Mean training loss over 20 updates and final held-out loss at update index 1,679. Each optimizer ran once. [Source data](https://github.com/marin-community/marin-logbooks/blob/3b2b1e0fbabf4778ece4bf34af53820d77f4de0d/logbooks/128-exp7-adam-expert-banks/notebook.md)*

## Limitations

Compare the optimizers within each data split. The training and held-out examples differ in difficulty. This single learning-rate setting favors MuonH on held-out loss. The planned agent tests, judged evaluations and reinforcement learning continuation remain unresolved.
