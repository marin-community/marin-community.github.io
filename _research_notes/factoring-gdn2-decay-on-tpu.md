---
title: "Factoring Gated DeltaNet-2’s decay for TPU matrix multiplies"
date: 2026-11-14
tags: [engineering]
description: "Atomic Ops BLR ran 2.13–3.38× as fast as Marin’s refactored Gated DeltaNet-2 kernel in eight single-TPU comparisons. Our September prototype outpaced the original Atomic Ops port."
---

Our Gated DeltaNet-2 kernel reuses decay factors across token pairs so the TPU can compute scores with matrix multiplies.

**Update, December 23, 2026.** In our [November 30 benchmark](https://github.com/marin-community/marin-logbooks/blob/15a551632701c59836f4b8085e61637d1648cb40/logbooks/42-gdn2-tpu/measurements/atomic-blr-20261130.md), the block-local rescaling (BLR) kernel in `atomic-ops==0.2.0` was **2.13–3.38× as fast as our refactored kernel** for forward and backward combined. That range covers eight single-device comparisons on TPU v5e, v5p, and v6e that passed our checks on both seeds. Our [September prototype’s speedup](https://github.com/marin-community/marin-logbooks/blob/bc377bb875485b5170d8eb222b2ee5d228fb0933/logbooks/42-gdn2-tpu/measurements/README.md) of 3.05–3.27× was against the [original Atomic Ops port](https://github.com/Akseleu-J/atomic-ops/tree/a9bd7c5315907d23ccf1ce6b033d46a196566888) (`atomic-ops==0.1.0`).

[Marin #9350](https://github.com/marin-community/marin/pull/9350) · [Logbook issue #42](https://github.com/marin-community/marin-logbooks/issues/42)

## Background

Gated DeltaNet-2 is a linear attention layer. It keeps a fixed-size matrix as state and uses a separate decay rate for each channel. A training kernel processes tokens in chunks so it can compute many interactions at once. Within a chunk, each later token’s query is scored against earlier tokens’ keys to help determine how much their updates contribute to its output. [Gated DeltaNet-2 paper](https://arxiv.org/abs/2605.22791)

For each channel, the cumulative log-decay is the sum of that channel’s log-decays through the current token. Subtract an earlier token’s cumulative value from a later token’s and exponentiate the difference to get the decay factor between them. The original Atomic Ops port computes this factor for every token pair and channel, multiplies it into the query and key components, and sums over channels.

## Approach

Split a chunk into two consecutive blocks. For a pair that spans the blocks, split the decay at the last token of the earlier block. In one channel, take a key at cumulative log-decay −1, a boundary token at −2, and two queries at −3 and −4. The factor from the key to the boundary is exp(−1). The query at −3 multiplies it by exp(−1) to get exp(−2). The query at −4 reuses the same key factor and multiplies it by exp(−2) to get exp(−3). [Score kernel](https://github.com/marin-community/marin/blob/3ddce3402ea81c3c4462864975fdf17851995acb/lib/levanter/src/levanter/kernels/pallas/gdn2/candidate/gdn2_fwd.py#L93-L126)

![Two queries, with cumulative log-decay minus three and minus four, reuse the same earlier key factor exp of minus one. Their pairwise factors are exp of minus two and exp of minus three.](/assets/images/research-notes/factoring-gdn2-decay-on-tpu/boundary-decay.png)

*Both queries reuse the decay factor from the key to the boundary.*

The kernel scales each query and key vector channel by channel with these token factors. The dot product of the two scaled vectors includes the correct decay in every channel. Stacking the scaled vectors as rows in query and key matrices lets the TPU compute the scores between the blocks in one matrix multiply, `Q @ K.T`. Each query reuses its factor across all 64 keys in a 64-by-64 score tile, and each key reuses its factor across all 64 queries. That takes 128 factors per channel in place of 4,096. Within a block, there is no shared split point between every valid key and query, so the kernel keeps the pairwise calculation there.

## Single-device benchmark

### September 2026

We tested batches of 4 and 8 with 4,096 tokens per sequence, six heads of width 128, and FP32 or BF16 inputs. We checked both kernels against an independent CPU implementation that processes one token at a time before accepting timings. [Benchmark method](https://github.com/marin-community/marin-logbooks/blob/bc377bb875485b5170d8eb222b2ee5d228fb0933/logbooks/42-gdn2-tpu/benchmark.md#correctness-and-timing)

On v6e at batch 8 in BF16, both kernels used the same tile sizes. Median forward-and-backward time was 72.03 ms for the original Atomic Ops port and 22.44 ms for our prototype. The prototype also changes the within-block score calculation and the triangular solve. The latency gain from the decay factorization alone remains unmeasured. [Source snapshots and timing samples](https://github.com/marin-community/marin-logbooks/blob/bc377bb875485b5170d8eb222b2ee5d228fb0933/logbooks/42-gdn2-tpu/measurements/README.md)

![Forward-and-backward kernel latency for the original Atomic Ops port and the September prototype on v5e, v5p, and v6e at batches 4 and 8 in FP32 and BF16. The prototype was 3.05 to 3.27 times as fast across all twelve comparisons.](/assets/images/research-notes/factoring-gdn2-decay-on-tpu/forward-backward-latency.png)

*The September comparison uses the original Atomic Ops port. Each point is the median of 20 synchronized calls using that implementation’s fastest tested tile for the workload.*

### November 30, 2026

At [Akseleu Omirbay’s suggestion](https://github.com/marin-community/marin-logbooks/issues/42#issuecomment-7131763995), we added the separate BLR implementation, [`atomic_gdn2.make_blr_trainable`](https://github.com/marin-community/marin-logbooks/blob/15a551632701c59836f4b8085e61637d1648cb40/logbooks/42-gdn2-tpu/benchmark.md#block-local-rescaling-baseline). We timed all three kernels on the same inputs. For example, at [batch 8 in BF16 on v5p](https://github.com/marin-community/marin-logbooks/blob/15a551632701c59836f4b8085e61637d1648cb40/logbooks/42-gdn2-tpu/measurements/atomic-blr-20261130.md#v5p-batch-8), forward and backward together took 98.32 ms for the original port, 30.05 ms for our refactored kernel, and 8.88 ms for BLR.

We used each kernel’s fastest tested configuration that matched the CPU reference within tolerance on both seeds for the output, final state, and all seven input gradients. The table shows [Marin’s forward-and-backward time divided by BLR’s](https://github.com/marin-community/marin-logbooks/blob/15a551632701c59836f4b8085e61637d1648cb40/logbooks/42-gdn2-tpu/measurements/atomic-blr-20261130-summary.csv). BLR was faster in all eight comparisons.

| TPU | Batch 4 FP32 | Batch 4 BF16 | Batch 8 BF16 |
| --- | ---: | ---: | ---: |
| v5e | 2.33× | 2.51× | 2.50× |
| v5p | 2.82× | 3.36× | 3.38× |
| v6e | 2.13× | 2.53× | — |
{: style="width: fit-content"}

We tested only 128-token chunks on v5e. On v6e, a worker failure interrupted the second seed at batch 8, so we excluded that BF16 comparison.

At batch 8 in FP32, BLR missed the [decay-gradient tolerance](https://github.com/marin-community/marin-logbooks/blob/15a551632701c59836f4b8085e61637d1648cb40/logbooks/42-gdn2-tpu/notebook.md#november-30-2026--atomic-ops-blr-baseline) on seed 0 on all three generations. On v4, BLR hit memory limits or an unsupported sublane gather during compilation. Neither Atomic Ops implementation yielded a v4 timing.

In November we set `wy_eps=0` to match the undamped CPU reference and limited log-decay magnitudes to 0.01. We haven’t tested the [standalone `atomic-gdn2-kernel` package](https://github.com/Akseleu-J/atomic-gdn2-kernel) (`0.4.0.dev0`) in this harness. We don’t know whether it resolves either issue or how it performs at stronger decay. We haven’t measured full-model training throughput.
