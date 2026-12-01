// Unit tests for the shared finish-reason ranking helper used by both
// OpenAI adapters (see src/providers/finish-reason.ts). These pin the
// "Done when" contract of issue #104: one worst-wins ranking, the winning
// reason keeps its raw providerReason, a tie keeps the first recorded
// choice, and no ranked reason yields "unknown".

import { describe, expect, it } from "vitest";

import { aggregateFinishReason, FINISH_REASON_PRIORITY } from "../../src/providers/finish-reason.js";

describe("aggregateFinishReason", () => {
  it("uses the documented worst-wins priority order", () => {
    expect(FINISH_REASON_PRIORITY).toEqual([
      "provider_error",
      "unknown",
      "network_error",
      "length",
      "cancelled",
      "complete",
    ]);
  });

  it("returns the worst-ranked candidate reason", () => {
    expect(
      aggregateFinishReason([
        { reason: "complete", providerReason: "stop" },
        { reason: "length", providerReason: "length" },
      ]),
    ).toEqual({ reason: "length", providerReason: "length" });
  });

  it("lets provider_error win over every other reason", () => {
    expect(
      aggregateFinishReason([
        { reason: "complete", providerReason: "stop" },
        { reason: "unknown", providerReason: "weird" },
        { reason: "provider_error", providerReason: "error" },
      ]),
    ).toEqual({ reason: "provider_error", providerReason: "error" });
  });

  it("keeps the first recorded choice on a tie", () => {
    expect(
      aggregateFinishReason([
        { reason: "length", providerReason: "length" },
        { reason: "length", providerReason: "max_tokens" },
      ]),
    ).toEqual({ reason: "length", providerReason: "length" });
  });

  it("carries the winning reason's raw providerReason", () => {
    expect(
      aggregateFinishReason([
        { reason: "complete", providerReason: "tool_calls" },
        { reason: "cancelled", providerReason: "cancelled" },
      ]),
    ).toEqual({ reason: "cancelled", providerReason: "cancelled" });
  });

  it("lets a strictly worse caller reason win", () => {
    expect(
      aggregateFinishReason(
        [{ reason: "complete", providerReason: "stop" }],
        "length",
        "length",
      ),
    ).toEqual({ reason: "length", providerReason: "length" });
  });

  it("ignores a less severe caller reason", () => {
    expect(
      aggregateFinishReason(
        [{ reason: "length", providerReason: "length" }],
        "complete",
        "stop",
      ),
    ).toEqual({ reason: "length", providerReason: "length" });
  });

  it("keeps the first recorded choice when the caller reason ties", () => {
    expect(
      aggregateFinishReason(
        [{ reason: "length", providerReason: "length" }],
        "length",
        "max_tokens",
      ),
    ).toEqual({ reason: "length", providerReason: "length" });
  });

  it("returns unknown with no ranked reason", () => {
    expect(aggregateFinishReason([])).toEqual({
      reason: "unknown",
      providerReason: undefined,
    });
  });

  it("returns unknown carrying the caller providerReason when nothing is ranked", () => {
    expect(aggregateFinishReason([], undefined, "error")).toEqual({
      reason: "unknown",
      providerReason: "error",
    });
  });
});
