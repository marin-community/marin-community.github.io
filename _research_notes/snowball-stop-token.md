---
title: "A missing stop token hid Snowball’s gains on SWE-100"
date: 2026-12-15
tags: [engineering]
description: "After we restored an end-of-turn token to Snowball’s generation settings, the model trained on 94,334 software traces scored 54.76% on SWE-100."
---

After we restored an end-of-turn token to Snowball’s generation settings, the model trained on 94,334 software traces scored 54.76% on SWE-100. The October starting checkpoint scored 36.70%. Our first evaluation put every fine-tuned model below 1%.

[Logbook #134](https://github.com/marin-community/marin-logbooks/issues/134) · [Marin #13422](https://github.com/marin-community/marin/issues/13422) · [Marin #11337](https://github.com/marin-community/marin/issues/11337)

## Approach

We wanted to measure how much supervised fine-tuning on software tasks helps a coding agent. We drew nested subsets from the same OpenThoughts-Agent release. The schedule gave larger subsets more optimizer updates. For each checkpoint we ran three attempts on each of 100 software repair tasks. The reported percentage is the share of scored attempts that passed the task tests. For example, the base passed 109 of 297 scored attempts.

One [saved interaction](https://github.com/marin-community/marin/issues/13422) explained why the first comparison was suspect. Snowball produced a complete action in JSON, emitted token 128009 and kept writing until it hit the 16,384-token limit. The agent needed control back to execute the action.

The base model accepted two stop IDs. The exporter copied the weights and model configuration but left out the generation configuration. The tokenizer supplied only 128001. We restored both IDs and checked which token actually ended a served response. On two pilot tasks all six historical trials timed out. Both tasks passed in the repaired pilot. [Study record](https://github.com/marin-community/marin-logbooks/issues/134#issuecomment-7727080415)

## Results

In the [rerun](https://github.com/marin-community/marin-logbooks/issues/134#issuecomment-7727080415), the 1,000-trace model still scored only 2.01%. At 3,162 traces the score reached 46.23%. Increasing the set another thirtyfold added 8.53 percentage points. The [later audit](https://github.com/marin-community/marin-logbooks/issues/134#issuecomment-7803961943) found all 300 SWE attempts accounted for at each dose.

![SWE-100 scores by training set size. Each model had 300 scheduled trials and 291 to 298 valid results.](/assets/images/research-notes/snowball-stop-token/figure.png)

*SWE-100 scores by training set size. Each model had 300 scheduled trials and 291 to 298 valid results. [Source data](https://github.com/marin-community/marin-logbooks/issues/134#issuecomment-7727080415)*

## Limitations

Check a served turn before launching a scaling sweep. A model can produce a valid action and still leave the harness waiting. These scores combine changes in data volume and training time. The two-task pilot isolates a concrete failure mode but cannot assign every missed task to it.
