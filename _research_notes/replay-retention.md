---
title: "Replay loss separated three learning rates that fit the SFT data similarly"
date: 2026-12-11
tags: [modeling]
description: "On four small models, raising the learning rate from 10 to 16 times the Mochi reference rate bought little on held-out fine-tuning text."
---

On four small models, raising the learning rate from 10 to 16 times the Mochi reference rate bought little on held-out fine-tuning text. It consistently made predictions worse on pretraining text. We picked 10 times the reference for the next test.

[Logbook #122](https://github.com/marin-community/marin-logbooks/issues/122) · [Logbook #119](https://github.com/marin-community/marin-logbooks/issues/119)

## Approach

Our [earlier sweep](https://github.com/marin-community/marin-logbooks/issues/119) used a longer training budget. The new supervised fine-tuning recipe used a tenth of the budget and reduced the share of pretraining examples mixed back in from 20% to 10%. We call that mixing step replay. The reference rate for both optimizers was 1% of each model’s peak pretraining rate for the Muon optimizer. We wanted to retain the ability to predict that earlier kind of text.

We trained Mix25 models at widths 512, 768, 1,024 and 1,536. At each learning rate we changed the sampled documents and their order across three seeds. We divided each held-out loss after training by its value before training. A ratio above one means prediction got worse. [Study record](https://github.com/marin-community/marin-logbooks/blob/6e4cb83ba8588b1981bad0cb136564ccb3902ae9/logbooks/122-sft-small-mix-lr/notebook.md)

## Results

At width 1,536, the fine-tuning loss ratios were 0.807, 0.804 and 0.801 at 10×, 12× and 16×. The corresponding pretraining loss ratios were 1.026, 1.032 and 1.045. At all four widths, the 16× setting added between 0.019 and 0.027 to the pretraining loss ratio compared with 10×. The ordering held at every width when averaged over the three data seeds.

![Mean percentage increase over three data seeds on the sweep’s held-out pretraining set. Lower means better retention.](/assets/images/research-notes/replay-retention/figure.png)

*Mean percentage increase over three data seeds on the sweep’s held-out pretraining set. Lower means better retention. [Source data](https://github.com/marin-community/marin-logbooks/blob/6e4cb83ba8588b1981bad0cb136564ccb3902ae9/logbooks/122-sft-small-mix-lr/notebook.md)*

## Limitations

The larger Mochi run tested only the reference rate. The recommendation trades a small change in fine-tuning loss for better retention on the measured text. We do not know whether it transfers to downstream tasks or to Mochi at the higher rates.
