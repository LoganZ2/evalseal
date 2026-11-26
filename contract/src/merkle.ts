// SPDX-License-Identifier: Apache-2.0
// Sorted Midnight Poseidon Merkle Tree (depth 10) for ZK non-membership contamination proofs.

import * as compactRuntime from '@midnight-ntwrk/compact-runtime';
import { pureCircuits, type CanaryExclusionWitness } from './managed/evalseal/contract/index.js';
import { deriveKey128FromText } from './crypto.js';

export const CORPUS_TREE_DEPTH = 10;
export const MAX_CORPUS_SIZE = 1024;
const MAX_UINT128 = (1n << 128n) - 1n;

const bytes32Type = new compactRuntime.CompactTypeBytes(32);
const corpusPathType = new compactRuntime.CompactTypeMerkleTreePath(CORPUS_TREE_DEPTH, bytes32Type);

export interface CorpusDocumentInput {
  readonly id: string;
  readonly label: string;
  readonly key?: bigint;
  readonly content?: string;
}

export interface CorpusTreeEntry {
  readonly index: number;
  readonly id: string;
  readonly label: string;
  readonly key: bigint;
  readonly leaf: Uint8Array;
}

export type ExclusionMode = 0 | 1 | 2;

export type ExclusionProofResult =
  | {
      readonly contaminated: false;
      readonly mode: ExclusionMode;
      readonly modeLabel: 'INTERIOR_GAP' | 'BELOW_MIN' | 'ABOVE_MAX';
      readonly leftIndex: number;
      readonly rightIndex: number;
      readonly witness: CanaryExclusionWitness;
    }
  | {
      readonly contaminated: true;
      readonly leakedIndex: number;
      readonly leakedEntry: CorpusTreeEntry;
      /**
       * Optional invalid witness constructed from the nearest valid leaves, useful for
       * proving that the on-chain Compact circuit `proveCanaryExclusion` cryptographically
       * rejects a contaminated model even if a dishonest lab attempts to submit a proof.
       */
      readonly forgedWitness: CanaryExclusionWitness;
    };

export class SortedCorpusTree {
  readonly root: bigint;
  readonly entries: readonly CorpusTreeEntry[];
  private readonly tree: compactRuntime.StateBoundedMerkleTree;

  constructor(documents: readonly CorpusDocumentInput[]) {
    if (documents.length < 2 || documents.length > MAX_CORPUS_SIZE) {
      throw new Error(`SortedCorpusTree requires between 2 and ${MAX_CORPUS_SIZE} documents, got ${documents.length}`);
    }

    const keyed = documents.map((doc) => {
      const key = doc.key ?? deriveKey128FromText(doc.content ?? doc.label);
      if (key < 0n || key > MAX_UINT128) {
        throw new Error(`Corpus key for "${doc.id}" must be a valid Uint<128>`);
      }
      return { id: doc.id, label: doc.label, key };
    });

    // Sort strictly ascending by 128-bit key and reject duplicates
    keyed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    for (let i = 1; i < keyed.length; i++) {
      if (keyed[i].key === keyed[i - 1].key) {
        throw new Error(
          `Duplicate corpus key detected between "${keyed[i - 1].id}" and "${keyed[i].id}"`
        );
      }
    }

    let stateTree = new compactRuntime.StateBoundedMerkleTree(CORPUS_TREE_DEPTH);
    const entries: CorpusTreeEntry[] = [];

    for (let i = 0; i < keyed.length; i++) {
      const leaf = pureCircuits.computeCorpusLeaf(keyed[i].key, BigInt(i));
      const aligned = {
        value: bytes32Type.toValue(leaf),
        alignment: bytes32Type.alignment(),
      };
      stateTree = stateTree.update(BigInt(i), aligned);
      entries.push({
        index: i,
        id: keyed[i].id,
        label: keyed[i].label,
        key: keyed[i].key,
        leaf,
      });
    }

    stateTree = stateTree.rehash();
    const rootAligned = stateTree.root();
    if (!rootAligned) {
      throw new Error('Failed to compute Midnight Merkle root for SortedCorpusTree');
    }

    this.tree = stateTree;
    this.entries = entries;
    this.root = compactRuntime.CompactTypeMerkleTreeDigest.fromValue(rootAligned.value).field;
  }

  get size(): number {
    return this.entries.length;
  }

  getPath(index: number): compactRuntime.MerkleTreePath<Uint8Array> {
    const entry = this.entries[index];
    if (!entry) {
      throw new Error(`Corpus leaf index ${index} out of bounds (0..${this.entries.length - 1})`);
    }
    const raw = this.tree.pathForLeaf(BigInt(index), {
      value: bytes32Type.toValue(entry.leaf),
      alignment: bytes32Type.alignment(),
    });
    if (!raw) {
      throw new Error(`Midnight StateBoundedMerkleTree returned no path for index ${index}`);
    }
    return corpusPathType.fromValue(raw.value);
  }

  findKeyIndex(targetKey: bigint): number {
    let lo = 0;
    let hi = this.entries.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const cur = this.entries[mid].key;
      if (cur === targetKey) return mid;
      if (cur < targetKey) lo = mid + 1;
      else hi = mid - 1;
    }
    return -1;
  }

  /**
   * Builds a sorted-Merkle non-membership witness for `canaryKey` against this corpus tree.
   * If `canaryKey` IS present in the training corpus (data contamination!), returns
   * `contaminated: true` along with a `forgedWitness` that can be passed to the circuit
   * to demonstrate cryptographic rejection.
   */
  buildExclusionProof(
    canaryKey: bigint,
    canarySalt: Uint8Array,
    canaryPath: compactRuntime.MerkleTreePath<Uint8Array>
  ): ExclusionProofResult {
    const leakedIndex = this.findKeyIndex(canaryKey);
    if (leakedIndex !== -1) {
      const leftIdx = Math.max(0, leakedIndex - 1);
      const rightIdx = Math.min(this.entries.length - 1, leakedIndex + 1);
      return {
        contaminated: true,
        leakedIndex,
        leakedEntry: this.entries[leakedIndex],
        forgedWitness: {
          canaryKey,
          canarySalt,
          canaryPath,
          mode: 0n,
          leftKey: this.entries[leftIdx].key,
          leftPath: this.getPath(leftIdx),
          rightKey: this.entries[rightIdx].key,
          rightPath: this.getPath(rightIdx),
        },
      };
    }

    // Mode 1: canaryKey < min(corpus)
    if (canaryKey < this.entries[0].key) {
      const minPath = this.getPath(0);
      return {
        contaminated: false,
        mode: 1,
        modeLabel: 'BELOW_MIN',
        leftIndex: 0,
        rightIndex: 0,
        witness: {
          canaryKey,
          canarySalt,
          canaryPath,
          mode: 1n,
          leftKey: this.entries[0].key,
          leftPath: minPath,
          rightKey: this.entries[0].key,
          rightPath: minPath,
        },
      };
    }

    // Mode 2: canaryKey > max(corpus)
    const lastIdx = this.entries.length - 1;
    if (canaryKey > this.entries[lastIdx].key) {
      const maxPath = this.getPath(lastIdx);
      return {
        contaminated: false,
        mode: 2,
        modeLabel: 'ABOVE_MAX',
        leftIndex: lastIdx,
        rightIndex: lastIdx,
        witness: {
          canaryKey,
          canarySalt,
          canaryPath,
          mode: 2n,
          leftKey: this.entries[lastIdx].key,
          leftPath: maxPath,
          rightKey: this.entries[lastIdx].key,
          rightPath: maxPath,
        },
      };
    }

    // Mode 0: interior gap — find unique i such that entries[i].key < canaryKey < entries[i+1].key
    let lo = 0;
    let hi = lastIdx;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.entries[mid].key < canaryKey) lo = mid;
      else hi = mid;
    }

    return {
      contaminated: false,
      mode: 0,
      modeLabel: 'INTERIOR_GAP',
      leftIndex: lo,
      rightIndex: lo + 1,
      witness: {
        canaryKey,
        canarySalt,
        canaryPath,
        mode: 0n,
        leftKey: this.entries[lo].key,
        leftPath: this.getPath(lo),
        rightKey: this.entries[lo + 1].key,
        rightPath: this.getPath(lo + 1),
      },
    };
  }
}
