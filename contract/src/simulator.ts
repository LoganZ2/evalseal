// SPDX-License-Identifier: Apache-2.0
// Multi-actor Midnight Compact VM Simulator for EvalSeal.
// Runs the ACTUAL compiled EvalSeal Compact contract (Compact 0.28 / runtime 0.21.0)
// with strict separation between public ledger state and per-actor private state.

import * as compactRuntime from '@midnight-ntwrk/compact-runtime';
import {
  BenchmarkPhase,
  Contract,
  ledger,
  pureCircuits,
  type CanaryExclusionWitness,
  type DisclosureWitness,
  type EvalItemWitness,
  type Ledger,
} from './managed/evalseal/contract/index.js';
import { createPrivateState, witnesses, type EvalSealPrivateState } from './witnesses.js';
import { bytesToHex, shortHex } from './crypto.js';

export interface BenchmarkInitParams {
  readonly benchmarkId: Uint8Array;
  readonly benchmarkName: string;
  readonly passThresholdBps: bigint;
  readonly requiredBatches: bigint;
  readonly canaryCount: bigint;
  readonly ownerSecretKey: Uint8Array;
}

export interface CircuitTxLog {
  readonly id: number;
  readonly timestamp: number;
  readonly actor: string;
  readonly circuit: string;
  readonly status: 'COMMITTED' | 'REJECTED';
  readonly publicSummary: string;
  readonly privateSummary: string;
  readonly durationMs: number;
  readonly error?: string;
}

export interface PublicModelRunSnapshot {
  readonly modelRunIdHex: string;
  readonly ownerLabCommitmentHex: string;
  readonly weightsCommitmentHex: string;
  readonly trainingCorpusRoot: string;
  readonly trainingCorpusSize: number;
  readonly cleanSplitVerified: number;
  readonly scoredItems: number;
  readonly passedItems: number;
  readonly certified: boolean | null;
  readonly certifiedScoreBps: number | null;
}

export interface PublicLedgerSnapshot {
  readonly contractAddress: string;
  readonly benchmarkIdHex: string;
  readonly benchmarkName: string;
  readonly ownerCommitmentHex: string;
  readonly passThresholdBps: number;
  readonly requiredBatches: number;
  readonly requiredItems: number;
  readonly canaryCount: number;
  readonly phase: 'SETUP' | 'ACTIVE' | 'FROZEN';
  readonly committedItems: number;
  readonly committedCanaries: number;
  readonly itemTreeRoot: string;
  readonly canaryTreeRoot: string;
  readonly committedItemCommitments: string[];
  readonly committedCanaryCommitments: string[];
  readonly registeredLabs: string[];
  readonly modelRuns: PublicModelRunSnapshot[];
  readonly itemNullifiers: string[];
  readonly canaryNullifiers: string[];
  readonly totalCertified: number;
  readonly disclosureCommitments: Array<{ disclosureIdHex: string; commitmentHex: string }>;
}

export interface PrivacyLeakCheckResult {
  readonly passed: boolean;
  readonly checkedSecrets: number;
  readonly leaks: Array<{ label: string; matchedHex: string }>;
  readonly publicLedgerByteSize: number;
}

interface ActorContext {
  readonly name: string;
  privateState: EvalSealPrivateState;
  zswapLocalState: compactRuntime.EncodedZswapLocalState;
}

export class EvalSealSimulator {
  readonly contract: Contract<EvalSealPrivateState>;
  readonly contractAddress: compactRuntime.ContractAddress;
  readonly benchmarkId: Uint8Array;

  private contractState: compactRuntime.ContractState;
  private readonly actors = new Map<string, ActorContext>();
  private readonly logs: CircuitTxLog[] = [];
  private txCounter = 0;

  private constructor(
    contract: Contract<EvalSealPrivateState>,
    contractAddress: compactRuntime.ContractAddress,
    benchmarkId: Uint8Array,
    initialContractState: compactRuntime.ContractState,
    ownerPrivateState: EvalSealPrivateState,
    ownerZswapLocalState: compactRuntime.EncodedZswapLocalState
  ) {
    this.contract = contract;
    this.contractAddress = contractAddress;
    this.benchmarkId = new Uint8Array(benchmarkId);
    this.contractState = initialContractState;
    this.actors.set('owner', {
      name: 'owner',
      privateState: ownerPrivateState,
      zswapLocalState: ownerZswapLocalState,
    });
  }

  static async deploy(params: BenchmarkInitParams): Promise<EvalSealSimulator> {
    const start = performance.now();
    const contract = new Contract<EvalSealPrivateState>(witnesses);
    const ownerPrivateState = createPrivateState(params.ownerSecretKey);
    const coinPublicKey = bytesToHex(params.ownerSecretKey);
    const constructorCtx = compactRuntime.createConstructorContext(
      ownerPrivateState,
      coinPublicKey
    );

    const initResult = await contract.initialState(
      constructorCtx,
      params.benchmarkId,
      params.benchmarkName,
      params.passThresholdBps,
      params.requiredBatches,
      params.canaryCount
    );

    const contractAddress = compactRuntime.sampleContractAddress();
    const sim = new EvalSealSimulator(
      contract,
      contractAddress,
      params.benchmarkId,
      initResult.currentContractState,
      initResult.currentPrivateState,
      initResult.currentZswapLocalState
    );

    sim.recordLog({
      actor: 'owner',
      circuit: 'constructor',
      status: 'COMMITTED',
      publicSummary: `Deployed "${params.benchmarkName}" (${params.requiredBatches * 4n} items, ${params.canaryCount} canaries, pass>=${Number(params.passThresholdBps) / 100}%)`,
      privateSummary: 'ownerSk hashed locally into ownerCommitment (never exposed)',
      durationMs: performance.now() - start,
    });
    return sim;
  }

  registerActor(name: string, secretKey: Uint8Array): Uint8Array {
    if (name === 'owner') {
      throw new Error('Actor name "owner" is reserved');
    }
    const coinPublicKey = bytesToHex(secretKey);
    this.actors.set(name, {
      name,
      privateState: createPrivateState(secretKey),
      zswapLocalState: compactRuntime.emptyZswapLocalState(coinPublicKey),
    });
    return pureCircuits.deriveLabCommitment(this.benchmarkId, secretKey);
  }

  getActorLabCommitment(name: string): Uint8Array {
    const actor = this.requireActor(name);
    return pureCircuits.deriveLabCommitment(this.benchmarkId, actor.privateState.secretKey);
  }

  getLedger(): Ledger {
    return ledger(this.contractState.data);
  }

  getTxLogs(): readonly CircuitTxLog[] {
    return this.logs;
  }

  getItemMerklePath(itemCommitment: Uint8Array): compactRuntime.MerkleTreePath<Uint8Array> {
    const path = this.getLedger().itemTree.findPathForLeaf(itemCommitment);
    if (!path) {
      throw new Error(`Item commitment ${shortHex(itemCommitment)} not found in itemTree`);
    }
    return path;
  }

  getCanaryMerklePath(canaryCommitment: Uint8Array): compactRuntime.MerkleTreePath<Uint8Array> {
    const path = this.getLedger().canaryTree.findPathForLeaf(canaryCommitment);
    if (!path) {
      throw new Error(`Canary commitment ${shortHex(canaryCommitment)} not found in canaryTree`);
    }
    return path;
  }

  private requireActor(name: string): ActorContext {
    const actor = this.actors.get(name);
    if (!actor) {
      throw new Error(`Unknown actor "${name}". Call registerActor() first.`);
    }
    return actor;
  }

  private createContextFor(
    actor: ActorContext,
    circuitId: string
  ): compactRuntime.CircuitContext<EvalSealPrivateState> {
    return compactRuntime.createCircuitContext({
      circuitId,
      contractAddress: this.contractAddress,
      coinPublicKeyOrZswapState: actor.zswapLocalState,
      contractState: this.contractState.data,
      privateState: actor.privateState,
    });
  }

  private recordLog(entry: Omit<CircuitTxLog, 'id' | 'timestamp'>): void {
    this.txCounter += 1;
    this.logs.push({
      id: this.txCounter,
      timestamp: Date.now(),
      ...entry,
    });
  }

  private async runCircuit<R>(
    actorName: string,
    circuitName: string,
    publicSummary: string,
    privateSummary: string,
    exec: (
      ctx: compactRuntime.CircuitContext<EvalSealPrivateState>
    ) => Promise<compactRuntime.CircuitResults<EvalSealPrivateState, R>>
  ): Promise<R> {
    const actor = this.requireActor(actorName);
    const start = performance.now();
    try {
      const ctx = this.createContextFor(actor, circuitName);
      const res = await exec(ctx);
      // Commit updated public contract state + actor's private state atomically
      this.contractState.data = res.context.callContext.currentQueryContext.state;
      if (res.context.callContext.currentPrivateState) {
        actor.privateState = res.context.callContext.currentPrivateState;
      }
      if (res.context.callContext.currentZswapLocalState) {
        actor.zswapLocalState = res.context.callContext.currentZswapLocalState;
      }
      this.recordLog({
        actor: actorName,
        circuit: circuitName,
        status: 'COMMITTED',
        publicSummary,
        privateSummary,
        durationMs: performance.now() - start,
      });
      return res.result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.recordLog({
        actor: actorName,
        circuit: circuitName,
        status: 'REJECTED',
        publicSummary,
        privateSummary,
        durationMs: performance.now() - start,
        error: msg,
      });
      throw err;
    }
  }

  // ── Owner Circuits ──────────────────────────────────────────────────────────

  async commitEvalItem(itemCommitment: Uint8Array, actorName = 'owner'): Promise<void> {
    await this.runCircuit(
      actorName,
      'commitEvalItem',
      `Inserted hiding item commitment ${shortHex(itemCommitment)} into itemTree`,
      'Question text, ground-truth answer & 256-bit salt stay private off-chain',
      (ctx) => this.contract.impureCircuits.commitEvalItem(ctx, itemCommitment)
    );
  }

  async commitCanary(canaryCommitment: Uint8Array, actorName = 'owner'): Promise<void> {
    await this.runCircuit(
      actorName,
      'commitCanary',
      `Inserted hiding canary commitment ${shortHex(canaryCommitment)} into canaryTree`,
      'Canary key (Uint128) & 256-bit blinding salt stay private off-chain',
      (ctx) => this.contract.impureCircuits.commitCanary(ctx, canaryCommitment)
    );
  }

  async activateBenchmark(actorName = 'owner'): Promise<void> {
    await this.runCircuit(
      actorName,
      'activateBenchmark',
      'Transitioned benchmark phase: SETUP -> ACTIVE',
      'Verified ownerSk matches sealed ownerCommitment in ZK',
      (ctx) => this.contract.impureCircuits.activateBenchmark(ctx)
    );
  }

  async registerLab(labCommitment: Uint8Array, actorName = 'owner'): Promise<void> {
    await this.runCircuit(
      actorName,
      'registerLab',
      `Accredited AI lab commitment ${shortHex(labCommitment)}`,
      'Verified ownerSk in ZK; lab secret key remains unknown even to owner',
      (ctx) => this.contract.impureCircuits.registerLab(ctx, labCommitment)
    );
  }

  async freezeBenchmark(actorName = 'owner'): Promise<void> {
    await this.runCircuit(
      actorName,
      'freezeBenchmark',
      'Transitioned benchmark phase: ACTIVE -> FROZEN',
      'Verified ownerSk in ZK',
      (ctx) => this.contract.impureCircuits.freezeBenchmark(ctx)
    );
  }

  // ── AI Lab Circuits ─────────────────────────────────────────────────────────

  async registerModelRun(
    actorName: string,
    modelRunId: Uint8Array,
    modelWeightsHash: Uint8Array,
    trainingCorpusRoot: bigint,
    trainingCorpusSize: bigint
  ): Promise<void> {
    await this.runCircuit(
      actorName,
      'registerModelRun',
      `Committed run ${shortHex(modelRunId)} (weights=${shortHex(modelWeightsHash)}, corpusSize=${trainingCorpusSize})`,
      'Proved accredited lab membership via labSk without revealing secret key; corpus documents remain private',
      (ctx) =>
        this.contract.impureCircuits.registerModelRun(
          ctx,
          modelRunId,
          modelWeightsHash,
          trainingCorpusRoot,
          trainingCorpusSize
        )
    );
  }

  async proveCanaryExclusion(
    actorName: string,
    modelRunId: Uint8Array,
    exclusionWitness: CanaryExclusionWitness
  ): Promise<void> {
    const actor = this.requireActor(actorName);
    actor.privateState.pendingCanaryExclusion = exclusionWitness;
    try {
      await this.runCircuit(
        actorName,
        'proveCanaryExclusion',
        `Incremented cleanSplitVerified for ${shortHex(modelRunId)} + published unlinkable canary nullifier`,
        `Verified canary membership in canaryTree + sorted-Merkle non-membership (mode=${exclusionWitness.mode}) against committed corpus root entirely in ZK`,
        (ctx) => this.contract.impureCircuits.proveCanaryExclusion(ctx, modelRunId)
      );
    } finally {
      actor.privateState.pendingCanaryExclusion = null;
    }
  }

  async submitEvalBatch(
    actorName: string,
    modelRunId: Uint8Array,
    batchWitnesses: EvalItemWitness[]
  ): Promise<bigint> {
    const actor = this.requireActor(actorName);
    actor.privateState.pendingEvalBatch = batchWitnesses;
    try {
      return await this.runCircuit(
        actorName,
        'submitEvalBatch',
        `Verified 4-item ZK eval batch for ${shortHex(modelRunId)} (only aggregate batch pass count & 4 unlinkable nullifiers disclosed)`,
        'Evaluated 4 private Q&A outputs against hidden ground-truth hashes inside ZK; per-question pass/fail NEVER hits ledger',
        (ctx) => this.contract.impureCircuits.submitEvalBatch(ctx, modelRunId)
      );
    } finally {
      actor.privateState.pendingEvalBatch = [];
    }
  }

  async finalizeCertification(
    actorName: string,
    modelRunId: Uint8Array,
    claimedScoreBps: bigint
  ): Promise<boolean> {
    return await this.runCircuit(
      actorName,
      'finalizeCertification',
      `Finalized ${shortHex(modelRunId)} at exact verified score ${(Number(claimedScoreBps) / 100).toFixed(2)}%`,
      'Verified labSk ownership + exact integer floor-division score invariant on-chain',
      (ctx) => this.contract.impureCircuits.finalizeCertification(ctx, modelRunId, claimedScoreBps)
    );
  }

  async grantSelectiveDisclosure(
    actorName: string,
    modelRunId: Uint8Array,
    disclosureId: Uint8Array,
    disclosureWitness: DisclosureWitness
  ): Promise<Uint8Array> {
    const actor = this.requireActor(actorName);
    const runKey = bytesToHex(modelRunId);
    actor.privateState.pendingDisclosures[runKey] = disclosureWitness;
    try {
      return await this.runCircuit(
        actorName,
        'grantSelectiveDisclosure',
        `Published selective disclosure commitment ${shortHex(disclosureId)} for certified run ${shortHex(modelRunId)}`,
        'Auditor public key, encrypted artifact bundle hash & salt remain private inside commitment',
        (ctx) =>
          this.contract.impureCircuits.grantSelectiveDisclosure(ctx, modelRunId, disclosureId)
      );
    } finally {
      delete actor.privateState.pendingDisclosures[runKey];
    }
  }

  // ── Public Ledger Inspection & Privacy Verification ─────────────────────────

  getPublicLedgerSnapshot(): PublicLedgerSnapshot {
    const l = this.getLedger();
    const phaseName =
      l.phase === BenchmarkPhase.SETUP
        ? 'SETUP'
        : l.phase === BenchmarkPhase.ACTIVE
          ? 'ACTIVE'
          : 'FROZEN';

    const modelRuns: PublicModelRunSnapshot[] = [];
    for (const [runId, ownerLab] of l.modelOwners) {
      const weights = l.modelWeightsCommitments.lookup(runId);
      const root = l.trainingManifestRoots.lookup(runId);
      const size = l.trainingManifestSizes.lookup(runId);
      const cleanSplit = l.cleanSplitVerified.lookup(runId).read();
      const scored = l.scoredItems.lookup(runId).read();
      const passed = l.passedItems.lookup(runId).read();
      const isCertified = l.certifiedModels.member(runId);
      modelRuns.push({
        modelRunIdHex: bytesToHex(runId),
        ownerLabCommitmentHex: bytesToHex(ownerLab),
        weightsCommitmentHex: bytesToHex(weights),
        trainingCorpusRoot: root.toString(),
        trainingCorpusSize: Number(size),
        cleanSplitVerified: Number(cleanSplit),
        scoredItems: Number(scored),
        passedItems: Number(passed),
        certified: isCertified ? l.certifiedModels.lookup(runId) : null,
        certifiedScoreBps: isCertified ? Number(l.certifiedScoreBps.lookup(runId)) : null,
      });
    }

    const disclosureCommitments: Array<{ disclosureIdHex: string; commitmentHex: string }> = [];
    for (const [discId, comm] of l.disclosureCommitments) {
      disclosureCommitments.push({
        disclosureIdHex: bytesToHex(discId),
        commitmentHex: bytesToHex(comm),
      });
    }

    return {
      contractAddress: String(this.contractAddress),
      benchmarkIdHex: bytesToHex(l.benchmarkId),
      benchmarkName: l.benchmarkName,
      ownerCommitmentHex: bytesToHex(l.ownerCommitment),
      passThresholdBps: Number(l.passThresholdBps),
      requiredBatches: Number(l.requiredBatches),
      requiredItems: Number(l.requiredItems),
      canaryCount: Number(l.canaryCount),
      phase: phaseName,
      committedItems: Number(l.committedItems),
      committedCanaries: Number(l.committedCanaries),
      itemTreeRoot: l.itemTree.root().field.toString(),
      canaryTreeRoot: l.canaryTree.root().field.toString(),
      committedItemCommitments: Array.from(l.committedItemSet).map(bytesToHex),
      committedCanaryCommitments: Array.from(l.committedCanarySet).map(bytesToHex),
      registeredLabs: Array.from(l.registeredLabs).map(bytesToHex),
      modelRuns,
      itemNullifiers: Array.from(l.itemNullifiers).map(bytesToHex),
      canaryNullifiers: Array.from(l.canaryNullifiers).map(bytesToHex),
      totalCertified: Number(l.totalCertified),
      disclosureCommitments,
    };
  }

  /**
   * Scans the ENTIRE serialized public Midnight ledger (both JSON snapshot and raw ledger cells)
   * to confirm that NONE of the supplied private secrets appear anywhere on chain.
   */
  runAdversaryLeakAudit(
    privateSecrets: ReadonlyArray<{ label: string; value: Uint8Array | bigint | string }>
  ): PrivacyLeakCheckResult {
    const snapshotJson = JSON.stringify(this.getPublicLedgerSnapshot()).toLowerCase();
    const rawStateText = this.contractState.data.toString(false).toLowerCase();
    const corpus = `${snapshotJson}\n${rawStateText}`;

    const leaks: Array<{ label: string; matchedHex: string }> = [];
    for (const secret of privateSecrets) {
      const needles: string[] = [];
      if (secret.value instanceof Uint8Array) {
        const hex = bytesToHex(secret.value).toLowerCase();
        if (hex.length >= 16) needles.push(hex);
      } else if (typeof secret.value === 'bigint') {
        const dec = secret.value.toString(10);
        const hex = secret.value.toString(16).padStart(32, '0').toLowerCase();
        if (dec.length >= 10) needles.push(dec);
        needles.push(hex);
      } else if (secret.value.length >= 6) {
        needles.push(secret.value.toLowerCase());
      }

      for (const needle of needles) {
        if (corpus.includes(needle)) {
          leaks.push({ label: secret.label, matchedHex: needle });
          break;
        }
      }
    }

    return {
      passed: leaks.length === 0,
      checkedSecrets: privateSecrets.length,
      leaks,
      publicLedgerByteSize: new TextEncoder().encode(snapshotJson).length,
    };
  }
}
