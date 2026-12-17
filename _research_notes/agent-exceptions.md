---
title: "Most zero scores on two long agent benchmarks carried an exception"
date: 2026-12-12
tags: [data]
description: "In an OpenThoughts-Agent archive, 62.2% of zero-reward Terminal-Bench 2 trials and 54.5% of zero-reward SWE-100 trials logged an exception."
---

In an OpenThoughts-Agent archive, 62.2% of zero-reward Terminal-Bench 2 trials and 54.5% of zero-reward SWE-100 trials logged an exception. On MedAgentBench the share was 15.1%.

[Logbook #132](https://github.com/marin-community/marin-logbooks/issues/132) · [Marin #10040](https://github.com/marin-community/marin/issues/10040) · [Marin #8361](https://github.com/marin-community/marin/issues/8361)

## Approach

We wanted to understand when training changes help agents on long tasks. A zero can mean a verifier rejected a completed solution. An agent can also run out of time before it submits a solution. The same reward can lead us to investigate very different parts of the system.

We inspected the [OpenThoughts-Agent evaluation archive](https://huggingface.co/spaces/open-thoughts/Agent-Eval-Archive) and an August snapshot of the project database. The analysis covered 2,591,045 attempts across 101 benchmarks. We counted exceptions across all attempts, then asked how often a zero reward came with an exception on each benchmark. [Study record](https://github.com/marin-community/marin-logbooks/issues/132)

## Results

Across the entire archive, 1,140,296 attempts logged an exception. Agent timeouts accounted for 750,292 and timeouts while summarizing the interaction history for another 367,199. Only 60 carried a verifier timeout.

The archive-wide counts do not give a timeout breakdown for each benchmark. For the two long benchmarks, a useful first check is to split zero scores by whether the episode timed out. Look at what the agent was doing when the clock ran out before deciding that the problem calls for more training examples of correct solutions.

![Each denominator includes only zero-reward trials on that benchmark. The archive mixes models and harnesses.](/assets/images/research-notes/agent-exceptions/figure.png)

*Each denominator includes only zero-reward trials on that benchmark. The archive mixes models and harnesses. [Source data](https://github.com/marin-community/marin-logbooks/issues/132)*

## Limitations

A timeout can reflect the policy itself. An agent stuck in a loop may use the whole budget. Removing every exception would change the question the benchmark answers. The [published analysis](https://github.com/marin-community/marin-logbooks/issues/132) gives aggregate counts. The underlying database snapshot is unavailable for independent trial-level checks.
