import type { StreamEndReason } from "../coordinator/protocol.js";

/**
 * The one stream-wide finish-reason ranking shared by the OpenAI adapters
 * (OpenAIStreamAdapter and OpenAICompatibleStreamAdapter). Both adapters
 * previously carried this ranking as their own duplicated copy
 * (LEGACY_REASON_PRIORITY in openai.ts and REASON_PRIORITY in
 * openai-compatible.ts): "provider_error" is strongest and "complete"
 * weakest, so at least one choice not finishing normally must dominate
 * the stream-wide reason.
 */
export const FINISH_REASON_PRIORITY: readonly StreamEndReason[] = [
  "provider_error",
  "unknown",
  "network_error",
  "length",
  "cancelled",
  "complete",
];

/**
 * One recorded finish reason offered to {@link aggregateFinishReason}.
 */
export interface FinishReasonCandidate {
  /** The normalized finish reason recorded for one choice. */
  reason: StreamEndReason;
  /** The raw provider finish reason that produced `reason`, when one was recorded. */
  providerReason?: string;
}

/**
 * Pick the one stream-wide finish reason from the per-choice terminal
 * reasons recorded (in first-recorded order) and an optional
 * caller-supplied reason. The worst-ranked reason wins; a tie keeps the
 * first recorded choice; when no ranked reason was recorded at all the
 * result is "unknown" and carries the caller-supplied provider reason, if
 * any. The winning reason carries the raw provider reason recorded with
 * it, so the aggregated provider_stream_end stays observable.
 */
export function aggregateFinishReason(
  candidates: Iterable<FinishReasonCandidate>,
  callerReason?: StreamEndReason,
  callerProviderReason?: string,
): { reason: StreamEndReason; providerReason?: string } {
  let worst: StreamEndReason | undefined;
  let worstRank = Infinity;
  let worstProviderReason: string | undefined;
  for (const candidate of candidates) {
    const rank = FINISH_REASON_PRIORITY.indexOf(candidate.reason);
    if (rank !== -1 && rank < worstRank) {
      worst = candidate.reason;
      worstRank = rank;
      worstProviderReason = candidate.providerReason;
    }
  }
  if (callerReason !== undefined) {
    const rank = FINISH_REASON_PRIORITY.indexOf(callerReason);
    if (rank !== -1 && rank < worstRank) {
      worst = callerReason;
      worstRank = rank;
      worstProviderReason = callerProviderReason;
    }
  }
  if (worst === undefined) {
    return { reason: "unknown", providerReason: callerProviderReason };
  }
  return { reason: worst, providerReason: worstProviderReason };
}
