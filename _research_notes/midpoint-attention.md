---
title: "Sharing a midpoint activation lowered validation loss at three model widths"
date: 2026-12-16
tags: [modeling]
description: "Three small mixture-of-experts models finished training with slightly lower Paloma loss when the upper layers built attention keys and values from the same midpoint activation."
---

Three small mixture-of-experts models finished training with slightly lower Paloma loss when the upper layers built attention keys and values from the same midpoint activation. Training throughput fell by less than 1% at each width.

[Marin #8196](https://github.com/marin-community/marin/issues/8196) · [Marin #6882](https://github.com/marin-community/marin/issues/6882)

## Approach

We wanted to reduce the work needed to process a long prompt before generating the first token. Usually each layer needs the output of the preceding layer to prepare its attention cache. In the [midpoint design](https://github.com/marin-community/marin/issues/8196), the first half runs as usual. Every upper layer then reads the same midpoint output to build its keys and values with its own weights. Queries still depend on the evolving hidden state.

For earlier prompt tokens, the upper layers could build their caches without computing every intervening attention output. The final prompt token still needs a pass through those layers to predict the next token. Before optimizing serving, we checked whether that restriction hurt a model’s ability to predict held-out text. We kept the layer count and parameter count fixed. [Study record](https://github.com/marin-community/marin/issues/8196)

## Results

At width 512, average loss across the Paloma text evaluation fell from 3.5794 to 3.5570. The [midpoint run](https://wandb.ai/marin-community/dial_moe/runs/MOE-YOCO-KV-JULY-001-d512) trained at 353,337 tokens per second over the last 100 steps, against 355,680 for the control. At widths 768 and 1,024 the loss improvements were 0.0050 and 0.0106.

In a [follow-up at width 512](https://github.com/marin-community/marin/issues/8196#issuecomment-5690944258), we replaced the direct residual connection into the upper half with a learned vector shared across positions. Loss rose to 3.6050. We kept the direct path in the design.

![Control loss minus midpoint loss at the end of training. Each positive difference favors the midpoint model. One seed per configuration.](/assets/images/research-notes/midpoint-attention/figure.png)

*Control loss minus midpoint loss at the end of training. Each positive difference favors the midpoint model. One seed per configuration. [Source data](https://github.com/marin-community/marin/issues/8196)*

## Limitations

Each comparison used one seed. The small loss differences could vary across repetitions. Training speed measures a different workload from prompt processing. The issue estimates arithmetic savings for prompts of 8,192 tokens. A serving benchmark would have to establish any latency gain.
