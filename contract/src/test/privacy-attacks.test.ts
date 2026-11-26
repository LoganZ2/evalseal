// SPDX-License-Identifier: Apache-2.0
// Adversarial Privacy & Zero-Leakage Audit Suite for EvalSeal.
// Proves that an adversary with 100% visibility into the Midnight public ledger recovers ZERO
// private questions, ground-truth answers, per-item grades, canary keys, training documents,
// actor secret keys, or cross-lab/cross-run nullifier linkages.

import { describe, expect, it } from 'vitest';
import {
  EvalSealSimulator,
  SortedCorpusTree,
  bytesEqual,
  canonicalAnswerHash,
  createMedGuardDemoFixture,
  deterministicBytes32,
  pureCircuits,
  type EvalItemWitness,
} from '../index.js';

describe('EvalSeal Adversarial Privacy & Zero-Leakage Guarantees', () => {
  it('leaks ZERO private witness secrets onto the public Midnight ledger after a full certified lifecycle', async () => {
    const fixture = createMedGuardDemoFixture();
    const sim = await EvalSealSimulator.deploy({
      benchmarkId: fixture.benchmarkId,
      benchmarkName: fixture.benchmarkName,
      passThresholdBps: fixture.passThresholdBps,
      requiredBatches: fixture.requiredBatches,
      canaryCount: fixture.canaryCount,
      ownerSecretKey: fixture.ownerSecretKey,
    });

    for (const item of fixture.items) await sim.commitEvalItem(item.commitment);
    for (const canary of fixture.canaries) await sim.commitCanary(canary.commitment);
    await sim.activateBenchmark();

    const labComm = sim.registerActor('helix', fixture.labSecretKey);
    await sim.registerLab(labComm);

    const model = fixture.models[0];
    const corpusTree = new SortedCorpusTree(model.trainingDocuments);
    await sim.registerModelRun('helix', model.modelRunId, model.modelWeightsHash, corpusTree.root, BigInt(corpusTree.size));

    for (const canary of fixture.canaries) {
      const p = corpusTree.buildExclusionProof(
        canary.canaryKey,
        canary.canarySalt,
        sim.getCanaryMerklePath(canary.commitment)
      );
      if (p.contaminated) throw new Error('Expected clean split');
      await sim.proveCanaryExclusion('helix', model.modelRunId, p.witness);
    }

    for (const startIdx of [0, 4]) {
      const batch: EvalItemWitness[] = [];
      for (let i = startIdx; i < startIdx + 4; i++) {
        const item = fixture.items[i];
        batch.push({
          questionHash: item.questionHash,
          answerHash: item.answerHash,
          itemSalt: item.itemSalt,
          modelAnswerHash: canonicalAnswerHash(model.answers[i]),
          merklePath: sim.getItemMerklePath(item.commitment),
        });
      }
      await sim.submitEvalBatch('helix', model.modelRunId, batch);
    }

    await sim.finalizeCertification('helix', model.modelRunId, 8750n);

    const disclosureId = deterministicBytes32('privacy-audit-disclosure');
    const encryptedBundleHash = deterministicBytes32('privacy-audit-encrypted-bundle');
    const disclosureSalt = deterministicBytes32('privacy-audit-disclosure-salt');
    await sim.grantSelectiveDisclosure('helix', model.modelRunId, disclosureId, {
      auditorPubKey: fixture.auditorPubKey,
      encryptedBundleHash,
      disclosureSalt,
    });

    // Assemble EVERY secret that existed in local witness memory across Owner + AI Lab
    const allPrivateSecrets: Array<{ label: string; value: Uint8Array | bigint | string }> = [
      { label: 'ownerSecretKey', value: fixture.ownerSecretKey },
      { label: 'labSecretKey', value: fixture.labSecretKey },
      { label: 'auditorPubKey', value: fixture.auditorPubKey },
      { label: 'encryptedBundleHash', value: encryptedBundleHash },
      { label: 'disclosureSalt', value: disclosureSalt },
    ];

    for (const item of fixture.items) {
      allPrivateSecrets.push(
        { label: `${item.id}:questionText`, value: item.question },
        { label: `${item.id}:answerText`, value: item.groundTruthAnswer },
        { label: `${item.id}:questionHash`, value: item.questionHash },
        { label: `${item.id}:answerHash`, value: item.answerHash },
        { label: `${item.id}:itemSalt`, value: item.itemSalt }
      );
    }

    for (const canary of fixture.canaries) {
      allPrivateSecrets.push(
        { label: `${canary.id}:canaryPhrase`, value: canary.canaryPhrase },
        { label: `${canary.id}:canaryKey`, value: canary.canaryKey },
        { label: `${canary.id}:canarySalt`, value: canary.canarySalt }
      );
    }

    for (const doc of corpusTree.entries) {
      allPrivateSecrets.push(
        { label: `${doc.id}:docLabel`, value: doc.label },
        { label: `${doc.id}:corpusKey`, value: doc.key },
        { label: `${doc.id}:corpusLeaf`, value: doc.leaf }
      );
    }

    // Verify 0 leaks across ALL 84 private secret artifacts!
    const audit = sim.runAdversaryLeakAudit(allPrivateSecrets);
    expect(audit.checkedSecrets).toBeGreaterThanOrEqual(80);
    expect(audit.leaks).toEqual([]);
    expect(audit.passed).toBe(true);
  });

  it('produces completely unlinkable item & canary nullifiers across two labs evaluating the exact same benchmark', async () => {
    const fixture = createMedGuardDemoFixture();
    const sim = await EvalSealSimulator.deploy({
      benchmarkId: fixture.benchmarkId,
      benchmarkName: fixture.benchmarkName,
      passThresholdBps: fixture.passThresholdBps,
      requiredBatches: fixture.requiredBatches,
      canaryCount: fixture.canaryCount,
      ownerSecretKey: fixture.ownerSecretKey,
    });
    for (const item of fixture.items) await sim.commitEvalItem(item.commitment);
    for (const canary of fixture.canaries) await sim.commitCanary(canary.commitment);
    await sim.activateBenchmark();

    const labASk = deterministicBytes32('lab-alpha-sk');
    const labBSk = deterministicBytes32('lab-beta-sk');
    await sim.registerLab(sim.registerActor('labA', labASk));
    await sim.registerLab(sim.registerActor('labB', labBSk));

    const runA = deterministicBytes32('run-alpha');
    const runB = deterministicBytes32('run-beta');
    const corpus = new SortedCorpusTree(fixture.models[0].trainingDocuments);

    await sim.registerModelRun('labA', runA, deterministicBytes32('wA'), corpus.root, BigInt(corpus.size));
    await sim.registerModelRun('labB', runB, deterministicBytes32('wB'), corpus.root, BigInt(corpus.size));

    // Both labs prove the exact same canary #0 and batch #0
    const p0 = corpus.buildExclusionProof(
      fixture.canaries[0].canaryKey,
      fixture.canaries[0].canarySalt,
      sim.getCanaryMerklePath(fixture.canaries[0].commitment)
    );
    if (p0.contaminated) throw new Error('Unexpected');

    await sim.proveCanaryExclusion('labA', runA, p0.witness);
    await sim.proveCanaryExclusion('labB', runB, p0.witness);

    const nullCanA = pureCircuits.computeCanaryNullifier(fixture.benchmarkId, runA, fixture.canaries[0].commitment, labASk);
    const nullCanB = pureCircuits.computeCanaryNullifier(fixture.benchmarkId, runB, fixture.canaries[0].commitment, labBSk);
    expect(bytesEqual(nullCanA, nullCanB)).toBe(false);

    // Nullifiers also do NOT equal the underlying canary or item commitments (uncorrelatable without labSk!)
    expect(bytesEqual(nullCanA, fixture.canaries[0].commitment)).toBe(false);
    expect(sim.getLedger().canaryNullifiers.size()).toBe(2n);

    const batchA: EvalItemWitness[] = fixture.items.slice(0, 4).map((item, idx) => ({
      questionHash: item.questionHash,
      answerHash: item.answerHash,
      itemSalt: item.itemSalt,
      modelAnswerHash: canonicalAnswerHash(fixture.models[0].answers[idx]),
      merklePath: sim.getItemMerklePath(item.commitment),
    }));
    await sim.submitEvalBatch('labA', runA, batchA);
    await sim.submitEvalBatch('labB', runB, batchA);

    // 4 items x 2 runs = 8 distinct unlinkable item nullifiers!
    expect(sim.getLedger().itemNullifiers.size()).toBe(8n);
    const snapshot = sim.getPublicLedgerSnapshot();
    const itemCommitmentSet = new Set(snapshot.committedItemCommitments);
    for (const nullifier of snapshot.itemNullifiers) {
      expect(itemCommitmentSet.has(nullifier)).toBe(false);
    }
  });

  it('hides which specific item failed inside a 4-item batch (indistinguishable public state)', async () => {
    const fixture = createMedGuardDemoFixture();
    // Deploy two identical benchmarks where Model X fails question #0 (3/4) and Model Y fails question #3 (3/4)
    const runBatchAndGetPublicCounters = async (failIdx: number) => {
      const sim = await EvalSealSimulator.deploy({
        benchmarkId: fixture.benchmarkId,
        benchmarkName: fixture.benchmarkName,
        passThresholdBps: 7500n,
        requiredBatches: 1n,
        canaryCount: 1n,
        ownerSecretKey: fixture.ownerSecretKey,
      });
      for (const item of fixture.items.slice(0, 4)) await sim.commitEvalItem(item.commitment);
      await sim.commitCanary(fixture.canaries[0].commitment);
      await sim.activateBenchmark();
      await sim.registerLab(sim.registerActor('lab', fixture.labSecretKey));

      const runId = deterministicBytes32('indistinguishable-run');
      const corpus = new SortedCorpusTree(fixture.models[0].trainingDocuments);
      await sim.registerModelRun('lab', runId, deterministicBytes32('weights'), corpus.root, BigInt(corpus.size));

      const batch: EvalItemWitness[] = fixture.items.slice(0, 4).map((item, idx) => ({
        questionHash: item.questionHash,
        answerHash: item.answerHash,
        itemSalt: item.itemSalt,
        modelAnswerHash:
          idx === failIdx
            ? canonicalAnswerHash('deliberately-wrong-answer')
            : item.answerHash,
        merklePath: sim.getItemMerklePath(item.commitment),
      }));
      const batchPasses = await sim.submitEvalBatch('lab', runId, batch);
      return {
        batchPasses,
        snapshot: sim.getPublicLedgerSnapshot(),
      };
    };

    const runFailQ0 = await runBatchAndGetPublicCounters(0);
    const runFailQ3 = await runBatchAndGetPublicCounters(3);

    expect(runFailQ0.batchPasses).toBe(3n);
    expect(runFailQ3.batchPasses).toBe(3n);

    // Every single public field (except random contractAddress) is BIT-FOR-BIT IDENTICAL!
    // An observer watching the Midnight ledger literally CANNOT distinguish whether Q0 or Q3 failed!
    expect({ ...runFailQ0.snapshot, contractAddress: 'NORM' }).toEqual({
      ...runFailQ3.snapshot,
      contractAddress: 'NORM',
    });
  });
});
