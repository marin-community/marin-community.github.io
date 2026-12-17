---
title: "Why we kept a separate cache per layer in Snowball’s native JAX server"
date: 2026-12-17
tags: [engineering]
description: "Our native Levanter serving stack runs Snowball in pure JAX."
---

Our native Levanter serving stack runs Snowball in pure JAX. With a separate cache per layer, it finished the AgentX replay on eight H100s in 652 seconds. This benchmark replays multi-turn agent requests with a context limit of 65,536 tokens. The fastest compact loop took 1,594 seconds. Compiled vLLM took 864 seconds on the same host as the original worker.

[Logbook #113](https://github.com/marin-community/marin-logbooks/issues/113) · [Marin #12074](https://github.com/marin-community/marin/issues/12074)

## Approach

Writing out all 26 layer calls gives the compiler a large program. We wanted to know whether a compact loop could match the original worker’s serving speed after warmup. Snowball caches the attention keys and values for earlier tokens so it can reuse them as it generates each response. Our [native worker](https://github.com/marin-community/marin/commit/3ca3c1ace32309094e817464064523bfeb296a46) gives each layer its own array.

A compact JAX loop can reuse the same code across layers. We tried looping one layer at a time and processing groups of layers. Both versions stored the cache in two large arrays, one for sliding-window attention and one for full attention.

In the two-array layout, updating eight rows in a dynamically selected full-attention layer took 1.434 milliseconds on one H100. The compiled update used 960 MiB of temporary storage, enough for an entire layer. Computing row offsets directly in a flat array brought the write down to 0.053 milliseconds, close to the 0.051 milliseconds for a separate per-layer array. [Study record](https://github.com/marin-community/marin-logbooks/blob/fa11fced326a9290df70be4a473c0a7fbed1f9ce/logbooks/113-snowball-64k-agentx/notebook.md)

## Results

We replayed 128 multi-turn traces with 2,864 requests and 1,531,264 output tokens. The clock started after compilation and warmup and stopped at the last response. Each native variant sent the same requests to the same replicas. Keeping two arrays but writing out every layer call still took 1,851 seconds. Unrolling alone did not recover the original speed. Flat addressing cut the grouped loop’s time from 2,370 to 1,594 seconds. Matching the isolated write speed still left over 15 minutes between that loop and the original worker. We kept the [per-layer cache](https://github.com/marin-community/marin/pull/12053).

![Native JAX cache layouts on eight H100s. Each bar shows one replay of the same 128 traces. Shorter is faster.](/assets/images/research-notes/snowball-cache/figure.png)

*Native JAX cache layouts on eight H100s. Each bar shows one replay of the same 128 traces. Shorter is faster. [Source data](https://github.com/marin-community/marin-logbooks/blob/fa11fced326a9290df70be4a473c0a7fbed1f9ce/logbooks/113-snowball-64k-agentx/notebook.md)*

## Same-host comparison with vLLM

We also ran [both servers on the same eight H100s](https://github.com/marin-community/marin-logbooks/blob/fa11fced326a9290df70be4a473c0a7fbed1f9ce/logbooks/113-snowball-64k-agentx/h100-makespan.md#final-same-host-h100-comparison) using the same BF16 checkpoint, requests and output lengths. We allowed up to 128 concurrent requests. Native JAX used two four-GPU replicas and prioritized traces using earlier timings for each task family. The November vLLM build (`47a8e415bff1`) used eight data-parallel workers with compilation and CUDA graphs enabled.

vLLM finished half the turns in 311 seconds. Native JAX took 416 seconds to reach that point. By 90% completion, JAX was 58 seconds ahead. It finished the full replay 24.6% sooner, averaging 2,350 output tokens per second against 1,772 for vLLM.

![Compiled vLLM reached halfway first. Native JAX reached 90% and finished the workload first.](/assets/images/research-notes/snowball-cache/servers.png)

*Elapsed seconds from release of the workload to each milestone. These times describe progress through the whole replay. Individual request latencies can differ. [Paired benchmark](https://github.com/marin-community/marin-logbooks/blob/fa11fced326a9290df70be4a473c0a7fbed1f9ce/logbooks/113-snowball-64k-agentx/h100-makespan.md#final-same-host-h100-comparison)*

## Limitations

The paired run compares two complete serving configurations. Scheduling and GPU layout differed, so the time difference cannot be attributed to the cache layout alone.

The native variants ran once each across different eight-H100 hosts. The write test excludes reads, communication and model computation, so it cannot explain the remaining gap. We measured completion time after warmup. A deployment that recompiles frequently would also need to measure startup costs.
