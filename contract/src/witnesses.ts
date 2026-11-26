// SPDX-License-Identifier: Apache-2.0
// Midnight Compact private state & witness implementations for EvalSeal.

import type { WitnessContext } from '@midnight-ntwrk/compact-runtime';
import type {
  CanaryExclusionWitness,
  DisclosureWitness,
  EvalItemWitness,
  Ledger,
  Witnesses,
} from './managed/evalseal/contract/index.js';
import { bytesToHex } from './crypto.js';

export interface EvalSealPrivateState {
  /** 32-byte actor secret key (benchmark owner or AI lab). Never disclosed on-chain. */
  readonly secretKey: Uint8Array;
  /** 4-item private batch loaded strictly on the prover's device for `submitEvalBatch`. */
  pendingEvalBatch: EvalItemWitness[];
  /** Private sorted-Merkle exclusion witness loaded for `proveCanaryExclusion`. */
  pendingCanaryExclusion: CanaryExclusionWitness | null;
  /** Selective auditor disclosure witnesses indexed by `bytesToHex(modelRunId)`. */
  pendingDisclosures: Record<string, DisclosureWitness>;
}

export function createPrivateState(secretKey: Uint8Array): EvalSealPrivateState {
  if (secretKey.length !== 32) {
    throw new Error(`EvalSeal secretKey must be 32 bytes, got ${secretKey.length}`);
  }
  return {
    secretKey: new Uint8Array(secretKey),
    pendingEvalBatch: [],
    pendingCanaryExclusion: null,
    pendingDisclosures: {},
  };
}

export const witnesses: Witnesses<EvalSealPrivateState> = {
  localSecretKey(
    context: WitnessContext<Ledger, EvalSealPrivateState>
  ): [EvalSealPrivateState, Uint8Array] {
    return [context.privateState, context.privateState.secretKey];
  },

  getEvalItemWitness(
    context: WitnessContext<Ledger, EvalSealPrivateState>,
    slotIndex: bigint
  ): [EvalSealPrivateState, EvalItemWitness] {
    const idx = Number(slotIndex);
    const item = context.privateState.pendingEvalBatch[idx];
    if (!item) {
      throw new Error(
        `EvalSeal witness error: missing private EvalItemWitness at slot ${idx} (batch size=${context.privateState.pendingEvalBatch.length})`
      );
    }
    return [context.privateState, item];
  },

  getCanaryExclusionWitness(
    context: WitnessContext<Ledger, EvalSealPrivateState>
  ): [EvalSealPrivateState, CanaryExclusionWitness] {
    const w = context.privateState.pendingCanaryExclusion;
    if (!w) {
      throw new Error('EvalSeal witness error: pendingCanaryExclusion is not loaded');
    }
    return [context.privateState, w];
  },

  getDisclosureWitness(
    context: WitnessContext<Ledger, EvalSealPrivateState>,
    modelRunId: Uint8Array
  ): [EvalSealPrivateState, DisclosureWitness] {
    const key = bytesToHex(modelRunId);
    const w = context.privateState.pendingDisclosures[key];
    if (!w) {
      throw new Error(`EvalSeal witness error: missing DisclosureWitness for modelRunId ${key}`);
    }
    return [context.privateState, w];
  },
};
