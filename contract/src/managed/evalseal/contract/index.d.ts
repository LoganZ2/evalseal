import type * as __compactRuntime from '@midnight-ntwrk/compact-runtime';

export enum BenchmarkPhase { SETUP = 0, ACTIVE = 1, FROZEN = 2 }

export type EvalItemWitness = { questionHash: Uint8Array;
                                answerHash: Uint8Array;
                                itemSalt: Uint8Array;
                                modelAnswerHash: Uint8Array;
                                merklePath: { leaf: Uint8Array,
                                              path: { sibling: { field: bigint },
                                                      goes_left: boolean
                                                    }[]
                                            }
                              };

export type CanaryExclusionWitness = { canaryKey: bigint;
                                       canarySalt: Uint8Array;
                                       canaryPath: { leaf: Uint8Array,
                                                     path: { sibling: { field: bigint
                                                                      },
                                                             goes_left: boolean
                                                           }[]
                                                   };
                                       mode: bigint;
                                       leftKey: bigint;
                                       leftPath: { leaf: Uint8Array,
                                                   path: { sibling: { field: bigint
                                                                    },
                                                           goes_left: boolean
                                                         }[]
                                                 };
                                       rightKey: bigint;
                                       rightPath: { leaf: Uint8Array,
                                                    path: { sibling: { field: bigint
                                                                     },
                                                            goes_left: boolean
                                                          }[]
                                                  }
                                     };

export type DisclosureWitness = { auditorPubKey: Uint8Array;
                                  encryptedBundleHash: Uint8Array;
                                  disclosureSalt: Uint8Array
                                };

export type Witnesses<PS> = {
  localSecretKey(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, Uint8Array];
  getEvalItemWitness(context: __compactRuntime.WitnessContext<Ledger, PS>,
                     slotIndex_0: bigint): [PS, EvalItemWitness];
  getCanaryExclusionWitness(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, CanaryExclusionWitness];
  getDisclosureWitness(context: __compactRuntime.WitnessContext<Ledger, PS>,
                       modelRunId_0: Uint8Array): [PS, DisclosureWitness];
}

export type ImpureCircuits<PS> = {
  commitEvalItem(context: __compactRuntime.CircuitContext<PS>,
                 itemCommitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  commitCanary(context: __compactRuntime.CircuitContext<PS>,
               canaryCommitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  activateBenchmark(context: __compactRuntime.CircuitContext<PS>): Promise<__compactRuntime.CircuitResults<PS, []>>;
  registerLab(context: __compactRuntime.CircuitContext<PS>,
              labCommitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  freezeBenchmark(context: __compactRuntime.CircuitContext<PS>): Promise<__compactRuntime.CircuitResults<PS, []>>;
  registerModelRun(context: __compactRuntime.CircuitContext<PS>,
                   modelRunId_0: Uint8Array,
                   modelWeightsHash_0: Uint8Array,
                   trainingCorpusRoot_0: bigint,
                   trainingCorpusSize_0: bigint): Promise<__compactRuntime.CircuitResults<PS, []>>;
  proveCanaryExclusion(context: __compactRuntime.CircuitContext<PS>,
                       modelRunId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  submitEvalBatch(context: __compactRuntime.CircuitContext<PS>,
                  modelRunId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, bigint>>;
  finalizeCertification(context: __compactRuntime.CircuitContext<PS>,
                        modelRunId_0: Uint8Array,
                        claimedScoreBps_0: bigint): Promise<__compactRuntime.CircuitResults<PS, boolean>>;
  grantSelectiveDisclosure(context: __compactRuntime.CircuitContext<PS>,
                           modelRunId_0: Uint8Array,
                           disclosureId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
}

export type ProvableCircuits<PS> = {
  commitEvalItem(context: __compactRuntime.CircuitContext<PS>,
                 itemCommitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  commitCanary(context: __compactRuntime.CircuitContext<PS>,
               canaryCommitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  activateBenchmark(context: __compactRuntime.CircuitContext<PS>): Promise<__compactRuntime.CircuitResults<PS, []>>;
  registerLab(context: __compactRuntime.CircuitContext<PS>,
              labCommitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  freezeBenchmark(context: __compactRuntime.CircuitContext<PS>): Promise<__compactRuntime.CircuitResults<PS, []>>;
  registerModelRun(context: __compactRuntime.CircuitContext<PS>,
                   modelRunId_0: Uint8Array,
                   modelWeightsHash_0: Uint8Array,
                   trainingCorpusRoot_0: bigint,
                   trainingCorpusSize_0: bigint): Promise<__compactRuntime.CircuitResults<PS, []>>;
  proveCanaryExclusion(context: __compactRuntime.CircuitContext<PS>,
                       modelRunId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  submitEvalBatch(context: __compactRuntime.CircuitContext<PS>,
                  modelRunId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, bigint>>;
  finalizeCertification(context: __compactRuntime.CircuitContext<PS>,
                        modelRunId_0: Uint8Array,
                        claimedScoreBps_0: bigint): Promise<__compactRuntime.CircuitResults<PS, boolean>>;
  grantSelectiveDisclosure(context: __compactRuntime.CircuitContext<PS>,
                           modelRunId_0: Uint8Array,
                           disclosureId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
}

export type PureCircuits = {
  deriveOwnerCommitment(id_0: Uint8Array, sk_0: Uint8Array): Uint8Array;
  deriveLabCommitment(id_0: Uint8Array, sk_0: Uint8Array): Uint8Array;
  computeEvalItemCommitment(id_0: Uint8Array,
                            questionHash_0: Uint8Array,
                            answerHash_0: Uint8Array,
                            itemSalt_0: Uint8Array): Uint8Array;
  computeCanaryCommitment(id_0: Uint8Array,
                          canaryKey_0: bigint,
                          canarySalt_0: Uint8Array): Uint8Array;
  computeCorpusLeaf(corpusKey_0: bigint, leafIndex_0: bigint): Uint8Array;
  computeItemNullifier(id_0: Uint8Array,
                       modelRunId_0: Uint8Array,
                       itemCommitment_0: Uint8Array,
                       labSk_0: Uint8Array): Uint8Array;
  computeCanaryNullifier(id_0: Uint8Array,
                         modelRunId_0: Uint8Array,
                         canaryCommitment_0: Uint8Array,
                         labSk_0: Uint8Array): Uint8Array;
  computeDisclosureCommitment(id_0: Uint8Array,
                              modelRunId_0: Uint8Array,
                              auditorPubKey_0: Uint8Array,
                              encryptedBundleHash_0: Uint8Array,
                              disclosureSalt_0: Uint8Array): Uint8Array;
  derivePathIndex10(p_0: { leaf: Uint8Array,
                           path: { sibling: { field: bigint },
                                   goes_left: boolean
                                 }[]
                         }): bigint;
}

export type Circuits<PS> = {
  deriveOwnerCommitment(context: __compactRuntime.CircuitContext<PS>,
                        id_0: Uint8Array,
                        sk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  deriveLabCommitment(context: __compactRuntime.CircuitContext<PS>,
                      id_0: Uint8Array,
                      sk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  computeEvalItemCommitment(context: __compactRuntime.CircuitContext<PS>,
                            id_0: Uint8Array,
                            questionHash_0: Uint8Array,
                            answerHash_0: Uint8Array,
                            itemSalt_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  computeCanaryCommitment(context: __compactRuntime.CircuitContext<PS>,
                          id_0: Uint8Array,
                          canaryKey_0: bigint,
                          canarySalt_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  computeCorpusLeaf(context: __compactRuntime.CircuitContext<PS>,
                    corpusKey_0: bigint,
                    leafIndex_0: bigint): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  computeItemNullifier(context: __compactRuntime.CircuitContext<PS>,
                       id_0: Uint8Array,
                       modelRunId_0: Uint8Array,
                       itemCommitment_0: Uint8Array,
                       labSk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  computeCanaryNullifier(context: __compactRuntime.CircuitContext<PS>,
                         id_0: Uint8Array,
                         modelRunId_0: Uint8Array,
                         canaryCommitment_0: Uint8Array,
                         labSk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  computeDisclosureCommitment(context: __compactRuntime.CircuitContext<PS>,
                              id_0: Uint8Array,
                              modelRunId_0: Uint8Array,
                              auditorPubKey_0: Uint8Array,
                              encryptedBundleHash_0: Uint8Array,
                              disclosureSalt_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  derivePathIndex10(context: __compactRuntime.CircuitContext<PS>,
                    p_0: { leaf: Uint8Array,
                           path: { sibling: { field: bigint },
                                   goes_left: boolean
                                 }[]
                         }): Promise<__compactRuntime.CircuitResults<PS, bigint>>;
  commitEvalItem(context: __compactRuntime.CircuitContext<PS>,
                 itemCommitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  commitCanary(context: __compactRuntime.CircuitContext<PS>,
               canaryCommitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  activateBenchmark(context: __compactRuntime.CircuitContext<PS>): Promise<__compactRuntime.CircuitResults<PS, []>>;
  registerLab(context: __compactRuntime.CircuitContext<PS>,
              labCommitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  freezeBenchmark(context: __compactRuntime.CircuitContext<PS>): Promise<__compactRuntime.CircuitResults<PS, []>>;
  registerModelRun(context: __compactRuntime.CircuitContext<PS>,
                   modelRunId_0: Uint8Array,
                   modelWeightsHash_0: Uint8Array,
                   trainingCorpusRoot_0: bigint,
                   trainingCorpusSize_0: bigint): Promise<__compactRuntime.CircuitResults<PS, []>>;
  proveCanaryExclusion(context: __compactRuntime.CircuitContext<PS>,
                       modelRunId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  submitEvalBatch(context: __compactRuntime.CircuitContext<PS>,
                  modelRunId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, bigint>>;
  finalizeCertification(context: __compactRuntime.CircuitContext<PS>,
                        modelRunId_0: Uint8Array,
                        claimedScoreBps_0: bigint): Promise<__compactRuntime.CircuitResults<PS, boolean>>;
  grantSelectiveDisclosure(context: __compactRuntime.CircuitContext<PS>,
                           modelRunId_0: Uint8Array,
                           disclosureId_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
}

export type Ledger = {
  readonly benchmarkId: Uint8Array;
  readonly benchmarkName: string;
  readonly ownerCommitment: Uint8Array;
  readonly passThresholdBps: bigint;
  readonly requiredBatches: bigint;
  readonly requiredItems: bigint;
  readonly canaryCount: bigint;
  readonly phase: BenchmarkPhase;
  itemTree: {
    isFull(): boolean;
    checkRoot(rt_0: { field: bigint }): boolean;
    root(): __compactRuntime.MerkleTreeDigest;
    firstFree(): bigint;
    pathForLeaf(index_0: bigint, leaf_0: Uint8Array): __compactRuntime.MerkleTreePath<Uint8Array>;
    findPathForLeaf(leaf_0: Uint8Array): __compactRuntime.MerkleTreePath<Uint8Array> | undefined;
    history(): Iterator<__compactRuntime.MerkleTreeDigest>
  };
  committedItemSet: {
    isEmpty(): boolean;
    size(): bigint;
    member(elem_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<Uint8Array>
  };
  readonly committedItems: bigint;
  canaryTree: {
    isFull(): boolean;
    checkRoot(rt_0: { field: bigint }): boolean;
    root(): __compactRuntime.MerkleTreeDigest;
    firstFree(): bigint;
    pathForLeaf(index_0: bigint, leaf_0: Uint8Array): __compactRuntime.MerkleTreePath<Uint8Array>;
    findPathForLeaf(leaf_0: Uint8Array): __compactRuntime.MerkleTreePath<Uint8Array> | undefined;
    history(): Iterator<__compactRuntime.MerkleTreeDigest>
  };
  committedCanarySet: {
    isEmpty(): boolean;
    size(): bigint;
    member(elem_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<Uint8Array>
  };
  readonly committedCanaries: bigint;
  registeredLabs: {
    isEmpty(): boolean;
    size(): bigint;
    member(elem_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<Uint8Array>
  };
  modelOwners: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): Uint8Array;
    [Symbol.iterator](): Iterator<[Uint8Array, Uint8Array]>
  };
  modelWeightsCommitments: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): Uint8Array;
    [Symbol.iterator](): Iterator<[Uint8Array, Uint8Array]>
  };
  trainingManifestRoots: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): bigint;
    [Symbol.iterator](): Iterator<[Uint8Array, bigint]>
  };
  trainingManifestSizes: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): bigint;
    [Symbol.iterator](): Iterator<[Uint8Array, bigint]>
  };
  cleanSplitVerified: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): { read(): bigint }
  };
  scoredItems: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): { read(): bigint }
  };
  passedItems: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): { read(): bigint }
  };
  itemNullifiers: {
    isEmpty(): boolean;
    size(): bigint;
    member(elem_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<Uint8Array>
  };
  canaryNullifiers: {
    isEmpty(): boolean;
    size(): bigint;
    member(elem_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<Uint8Array>
  };
  certifiedModels: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<[Uint8Array, boolean]>
  };
  certifiedScoreBps: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): bigint;
    [Symbol.iterator](): Iterator<[Uint8Array, bigint]>
  };
  readonly totalCertified: bigint;
  disclosureCommitments: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): Uint8Array;
    [Symbol.iterator](): Iterator<[Uint8Array, Uint8Array]>
  };
}

export declare class Contract<PS = any, W extends Witnesses<PS> = Witnesses<PS>> {
  witnesses: W;
  circuits: Circuits<PS>;
  impureCircuits: ImpureCircuits<PS>;
  provableCircuits: ProvableCircuits<PS>;
  constructor(witnesses: W);
  initialState(context: __compactRuntime.ConstructorContext<PS>,
               id_0: Uint8Array,
               name_0: string,
               thresholdBps_0: bigint,
               batchesRequired_0: bigint,
               totalCanaries_0: bigint): Promise<__compactRuntime.ConstructorResult<PS>>;
}

export declare function ledger(state: __compactRuntime.StateValue | __compactRuntime.ChargedState): Ledger;
export declare const pureCircuits: PureCircuits;
export declare const expectedVk: Record<string, string>;
export declare const circuitSignatures: __compactRuntime.CircuitSignatures;
export declare const declaredInterfaces: __compactRuntime.DeclaredInterfaces;
