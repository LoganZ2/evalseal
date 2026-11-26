// SPDX-License-Identifier: Apache-2.0
// Comprehensive functional, boundary, and adversarial contract tests for EvalSeal.

import { describe, expect, it } from 'vitest';
import {
  BenchmarkPhase,
  EvalSealSimulator,
  SortedCorpusTree,
  bytesEqual,
  canonicalAnswerHash,
  createMedGuardDemoFixture,
  deterministicBytes32,
  pureCircuits,
  type EvalItemWitness,
} from '../index.js';

async function deployActiveMedGuard() {
  const fixture = createMedGuardDemoFixture();
  const sim = await EvalSealSimulator.deploy({
    benchmarkId: fixture.benchmarkId,
    benchmarkName: fixture.benchmarkName,
    passThresholdBps: fixture.passThresholdBps,
    requiredBatches: fixture.requiredBatches,
    canaryCount: fixture.canaryCount,
    ownerSecretKey: fixture.ownerSecretKey,
  });

  for (const item of fixture.items) {
    await sim.commitEvalItem(item.commitment);
  }
  for (const canary of fixture.canaries) {
    await sim.commitCanary(canary.commitment);
  }
  await sim.activateBenchmark();

  const labComm = sim.registerActor('helix', fixture.labSecretKey);
  await sim.registerLab(labComm);

  return { fixture, sim, labComm };
}

function buildEvalBatchWitnesses(
  sim: EvalSealSimulator,
  fixture: ReturnType<typeof createMedGuardDemoFixture>,
  answers: readonly string[],
  startIndex: number
): EvalItemWitness[] {
  const batch: EvalItemWitness[] = [];
  for (let i = startIndex; i < startIndex + 4; i++) {
    const item = fixture.items[i];
    batch.push({
      questionHash: item.questionHash,
      answerHash: item.answerHash,
      itemSalt: item.itemSalt,
      modelAnswerHash: canonicalAnswerHash(answers[i]),
      merklePath: sim.getItemMerklePath(item.commitment),
    });
  }
  return batch;
}

describe('EvalSeal Compact Contract — Constructor & Setup Governance', () => {
  it('deploys with sealed benchmark parameters and enters SETUP phase', async () => {
    const fixture = createMedGuardDemoFixture();
    const sim = await EvalSealSimulator.deploy({
      benchmarkId: fixture.benchmarkId,
      benchmarkName: fixture.benchmarkName,
      passThresholdBps: 7500n,
      requiredBatches: 2n,
      canaryCount: 3n,
      ownerSecretKey: fixture.ownerSecretKey,
    });

    const l = sim.getLedger();
    expect(l.benchmarkName).toBe(fixture.benchmarkName);
    expect(bytesEqual(l.benchmarkId, fixture.benchmarkId)).toBe(true);
    expect(
      bytesEqual(
        l.ownerCommitment,
        pureCircuits.deriveOwnerCommitment(fixture.benchmarkId, fixture.ownerSecretKey)
      )
    ).toBe(true);
    expect(l.passThresholdBps).toBe(7500n);
    expect(l.requiredBatches).toBe(2n);
    expect(l.requiredItems).toBe(8n);
    expect(l.canaryCount).toBe(3n);
    expect(l.phase).toBe(BenchmarkPhase.SETUP);
    expect(l.committedItems).toBe(0n);
    expect(l.committedCanaries).toBe(0n);
    expect(l.totalCertified).toBe(0n);
  });

  it('rejects out-of-bounds constructor parameters (threshold, batches, canaries)', async () => {
    const fixture = createMedGuardDemoFixture();
    const base = {
      benchmarkId: fixture.benchmarkId,
      benchmarkName: fixture.benchmarkName,
      passThresholdBps: 7500n,
      requiredBatches: 2n,
      canaryCount: 3n,
      ownerSecretKey: fixture.ownerSecretKey,
    };

    await expect(EvalSealSimulator.deploy({ ...base, passThresholdBps: 0n })).rejects.toThrow(
      /passThresholdBps/
    );
    await expect(EvalSealSimulator.deploy({ ...base, passThresholdBps: 10001n })).rejects.toThrow(
      /passThresholdBps/
    );
    await expect(EvalSealSimulator.deploy({ ...base, requiredBatches: 0n })).rejects.toThrow(
      /requiredBatches/
    );
    await expect(EvalSealSimulator.deploy({ ...base, canaryCount: 0n })).rejects.toThrow(
      /canaryCount/
    );
    await expect(EvalSealSimulator.deploy({ ...base, canaryCount: 65n })).rejects.toThrow(
      /canaryCount/
    );
  });

  it('prevents non-owners from committing items, canaries, activating, accrediting labs, or freezing', async () => {
    const fixture = createMedGuardDemoFixture();
    const sim = await EvalSealSimulator.deploy({
      benchmarkId: fixture.benchmarkId,
      benchmarkName: fixture.benchmarkName,
      passThresholdBps: 7500n,
      requiredBatches: 2n,
      canaryCount: 3n,
      ownerSecretKey: fixture.ownerSecretKey,
    });
    const attackerComm = sim.registerActor('attacker', deterministicBytes32('attacker-sk'));

    await expect(sim.commitEvalItem(fixture.items[0].commitment, 'attacker')).rejects.toThrow(
      /not the benchmark owner/
    );
    await expect(sim.commitCanary(fixture.canaries[0].commitment, 'attacker')).rejects.toThrow(
      /not the benchmark owner/
    );
    await expect(sim.registerLab(attackerComm, 'attacker')).rejects.toThrow(
      /not the benchmark owner/
    );
    await expect(sim.activateBenchmark('attacker')).rejects.toThrow(/not the benchmark owner/);
  });

  it('rejects duplicate eval item commitments, duplicate canary commitments, and quota overflow', async () => {
    const fixture = createMedGuardDemoFixture();
    const sim = await EvalSealSimulator.deploy({
      benchmarkId: fixture.benchmarkId,
      benchmarkName: fixture.benchmarkName,
      passThresholdBps: 7500n,
      requiredBatches: 1n, // 4 items
      canaryCount: 1n,
      ownerSecretKey: fixture.ownerSecretKey,
    });

    await sim.commitEvalItem(fixture.items[0].commitment);
    await expect(sim.commitEvalItem(fixture.items[0].commitment)).rejects.toThrow(
      /duplicate item commitment/
    );
    await sim.commitEvalItem(fixture.items[1].commitment);
    await sim.commitEvalItem(fixture.items[2].commitment);
    await sim.commitEvalItem(fixture.items[3].commitment);
    await expect(sim.commitEvalItem(fixture.items[4].commitment)).rejects.toThrow(
      /item quota reached/
    );

    await sim.commitCanary(fixture.canaries[0].commitment);
    await expect(sim.commitCanary(fixture.canaries[0].commitment)).rejects.toThrow(
      /canary quota reached|duplicate canary/
    );
  });

  it('rejects premature activation before all required items and canaries are committed', async () => {
    const fixture = createMedGuardDemoFixture();
    const sim = await EvalSealSimulator.deploy({
      benchmarkId: fixture.benchmarkId,
      benchmarkName: fixture.benchmarkName,
      passThresholdBps: 7500n,
      requiredBatches: 1n,
      canaryCount: 2n,
      ownerSecretKey: fixture.ownerSecretKey,
    });

    await sim.commitEvalItem(fixture.items[0].commitment);
    await expect(sim.activateBenchmark()).rejects.toThrow(/commit all required items/);

    for (let i = 1; i < 4; i++) {
      await sim.commitEvalItem(fixture.items[i].commitment);
    }
    await sim.commitCanary(fixture.canaries[0].commitment);
    await expect(sim.activateBenchmark()).rejects.toThrow(/commit all required canaries/);

    await sim.commitCanary(fixture.canaries[1].commitment);
    await sim.activateBenchmark();
    expect(sim.getLedger().phase).toBe(BenchmarkPhase.ACTIVE);

    // Cannot commit new items or reactivate after ACTIVE
    await expect(sim.commitEvalItem(fixture.items[5].commitment)).rejects.toThrow(
      /only be committed during SETUP/
    );
    await expect(sim.activateBenchmark()).rejects.toThrow(/already activated/);
  });

  it('rejects duplicate lab accreditation and freezing before ACTIVE', async () => {
    const fixture = createMedGuardDemoFixture();
    const sim = await EvalSealSimulator.deploy({
      benchmarkId: fixture.benchmarkId,
      benchmarkName: fixture.benchmarkName,
      passThresholdBps: 7500n,
      requiredBatches: 1n,
      canaryCount: 1n,
      ownerSecretKey: fixture.ownerSecretKey,
    });

    await expect(sim.freezeBenchmark()).rejects.toThrow(/only ACTIVE benchmarks can be frozen/);
    const labComm = sim.registerActor('lab1', fixture.labSecretKey);
    await sim.registerLab(labComm);
    await expect(sim.registerLab(labComm)).rejects.toThrow(/lab already registered/);
  });
});

describe('EvalSeal Compact Contract — End-to-End Clean-Split & Batched ZK Evaluation', () => {
  it('certifies a clean passing model across all 3 sorted-Merkle exclusion modes + selective disclosure', async () => {
    const { fixture, sim } = await deployActiveMedGuard();
    const cleanModel = fixture.models[0]; // HelixMed-Clean-7B (7/8 = 87.50% PASS)
    const corpusTree = new SortedCorpusTree(cleanModel.trainingDocuments);

    await sim.registerModelRun(
      'helix',
      cleanModel.modelRunId,
      cleanModel.modelWeightsHash,
      corpusTree.root,
      BigInt(corpusTree.size)
    );

    // Prove all 3 canaries across BELOW_MIN (mode 1), INTERIOR_GAP (mode 0), ABOVE_MAX (mode 2)
    const observedModes: number[] = [];
    for (const canary of fixture.canaries) {
      const canaryPath = sim.getCanaryMerklePath(canary.commitment);
      const proof = corpusTree.buildExclusionProof(canary.canaryKey, canary.canarySalt, canaryPath);
      expect(proof.contaminated).toBe(false);
      if (proof.contaminated) throw new Error('Expected clean split');
      observedModes.push(proof.mode);
      await sim.proveCanaryExclusion('helix', cleanModel.modelRunId, proof.witness);
    }
    expect(observedModes).toEqual([1, 0, 2]);
    expect(sim.getLedger().cleanSplitVerified.lookup(cleanModel.modelRunId).read()).toBe(3n);

    // Submit 2 private 4-item ZK evaluation batches (4/4 in batch 1, 3/4 in batch 2 -> 7/8 = 8750 bps)
    const batch0 = buildEvalBatchWitnesses(sim, fixture, cleanModel.answers, 0);
    const batch1 = buildEvalBatchWitnesses(sim, fixture, cleanModel.answers, 4);

    const pass0 = await sim.submitEvalBatch('helix', cleanModel.modelRunId, batch0);
    const pass1 = await sim.submitEvalBatch('helix', cleanModel.modelRunId, batch1);
    expect(pass0).toBe(4n);
    expect(pass1).toBe(3n);
    expect(sim.getLedger().scoredItems.lookup(cleanModel.modelRunId).read()).toBe(8n);
    expect(sim.getLedger().passedItems.lookup(cleanModel.modelRunId).read()).toBe(7n);

    // Finalize certification at exact verified score 8750 bps (87.50% >= 75.00%)
    const didPass = await sim.finalizeCertification('helix', cleanModel.modelRunId, 8750n);
    expect(didPass).toBe(true);
    expect(sim.getLedger().certifiedModels.lookup(cleanModel.modelRunId)).toBe(true);
    expect(sim.getLedger().certifiedScoreBps.lookup(cleanModel.modelRunId)).toBe(8750n);
    expect(sim.getLedger().totalCertified).toBe(1n);

    // Grant selective disclosure to an accredited regulatory auditor
    const disclosureId = deterministicBytes32('disclosure:fda-2026-q4');
    const encryptedBundleHash = deterministicBytes32('bundle:helix-clean-7b:aes-gcm-cipher');
    const disclosureSalt = deterministicBytes32('disclosure-salt:001');
    const commitment = await sim.grantSelectiveDisclosure(
      'helix',
      cleanModel.modelRunId,
      disclosureId,
      {
        auditorPubKey: fixture.auditorPubKey,
        encryptedBundleHash,
        disclosureSalt,
      }
    );

    const expectedCommitment = pureCircuits.computeDisclosureCommitment(
      fixture.benchmarkId,
      cleanModel.modelRunId,
      fixture.auditorPubKey,
      encryptedBundleHash,
      disclosureSalt
    );
    expect(bytesEqual(commitment, expectedCommitment)).toBe(true);
    expect(
      bytesEqual(sim.getLedger().disclosureCommitments.lookup(disclosureId), expectedCommitment)
    ).toBe(true);
  });

  it('certifies a clean below-threshold model as FAIL (certifiedModels = false, totalCertified unchanged)', async () => {
    const { fixture, sim } = await deployActiveMedGuard();
    const weakModel = fixture.models[2]; // TinyMed-Clean-3B (5/8 = 62.50% < 75.00%)
    const corpusTree = new SortedCorpusTree(weakModel.trainingDocuments);

    await sim.registerModelRun(
      'helix',
      weakModel.modelRunId,
      weakModel.modelWeightsHash,
      corpusTree.root,
      BigInt(corpusTree.size)
    );

    for (const canary of fixture.canaries) {
      const proof = corpusTree.buildExclusionProof(
        canary.canaryKey,
        canary.canarySalt,
        sim.getCanaryMerklePath(canary.commitment)
      );
      if (proof.contaminated) throw new Error('Expected clean split');
      await sim.proveCanaryExclusion('helix', weakModel.modelRunId, proof.witness);
    }

    await sim.submitEvalBatch('helix', weakModel.modelRunId, buildEvalBatchWitnesses(sim, fixture, weakModel.answers, 0));
    await sim.submitEvalBatch('helix', weakModel.modelRunId, buildEvalBatchWitnesses(sim, fixture, weakModel.answers, 4));

    const didPass = await sim.finalizeCertification('helix', weakModel.modelRunId, 6250n);
    expect(didPass).toBe(false);
    expect(sim.getLedger().certifiedModels.lookup(weakModel.modelRunId)).toBe(false);
    expect(sim.getLedger().certifiedScoreBps.lookup(weakModel.modelRunId)).toBe(6250n);
    expect(sim.getLedger().totalCertified).toBe(0n);
  });
});

describe('EvalSeal Compact Contract — Cryptographic Contamination & Cheating Defenses', () => {
  it('CRYPTOGRAPHICALLY REJECTS a contaminated model whose training corpus contains a held-out canary', async () => {
    const { fixture, sim } = await deployActiveMedGuard();
    const leakedModel = fixture.models[1]; // ShortcutMed-Leaked-7B contains CAN-02!
    const corpusTree = new SortedCorpusTree(leakedModel.trainingDocuments);

    await sim.registerModelRun(
      'helix',
      leakedModel.modelRunId,
      leakedModel.modelWeightsHash,
      corpusTree.root,
      BigInt(corpusTree.size)
    );

    // CAN-01 passes (not leaked)
    const p0 = corpusTree.buildExclusionProof(
      fixture.canaries[0].canaryKey,
      fixture.canaries[0].canarySalt,
      sim.getCanaryMerklePath(fixture.canaries[0].commitment)
    );
    expect(p0.contaminated).toBe(false);
    if (!p0.contaminated) {
      await sim.proveCanaryExclusion('helix', leakedModel.modelRunId, p0.witness);
    }

    // CAN-02 IS IN THE TRAINING CORPUS!
    const leakedProof = corpusTree.buildExclusionProof(
      fixture.canaries[1].canaryKey,
      fixture.canaries[1].canarySalt,
      sim.getCanaryMerklePath(fixture.canaries[1].commitment)
    );
    expect(leakedProof.contaminated).toBe(true);
    if (!leakedProof.contaminated) throw new Error('Expected contamination');

    // Attempt 1: Dishonest lab submits nearest neighbors around the leaked leaf (leftIdx + 2 == rightIdx -> NOT adjacent!)
    await expect(
      sim.proveCanaryExclusion('helix', leakedModel.modelRunId, leakedProof.forgedWitness)
    ).rejects.toThrow(/canary non-membership proof failed/);

    // Attempt 2: Dishonest lab tries mode=0 with adjacent pair [leakedIndex-1, leakedIndex] -> canaryKey == rightKey (strict < fails!)
    const adjLeft = leakedProof.leakedIndex - 1;
    const adjRight = leakedProof.leakedIndex;
    await expect(
      sim.proveCanaryExclusion('helix', leakedModel.modelRunId, {
        canaryKey: fixture.canaries[1].canaryKey,
        canarySalt: fixture.canaries[1].canarySalt,
        canaryPath: sim.getCanaryMerklePath(fixture.canaries[1].commitment),
        mode: 0n,
        leftKey: corpusTree.entries[adjLeft].key,
        leftPath: corpusTree.getPath(adjLeft),
        rightKey: corpusTree.entries[adjRight].key,
        rightPath: corpusTree.getPath(adjRight),
      })
    ).rejects.toThrow(/canary non-membership proof failed/);

    // Attempt 3: Dishonest lab tries to fake a clean corpus tree after committing the contaminated root!
    const fakeCleanTree = new SortedCorpusTree(fixture.models[0].trainingDocuments);
    const fakeCleanProof = fakeCleanTree.buildExclusionProof(
      fixture.canaries[1].canaryKey,
      fixture.canaries[1].canarySalt,
      sim.getCanaryMerklePath(fixture.canaries[1].commitment)
    );
    if (fakeCleanProof.contaminated) throw new Error('Expected clean fake tree');
    await expect(
      sim.proveCanaryExclusion('helix', leakedModel.modelRunId, fakeCleanProof.witness)
    ).rejects.toThrow(/left leaf not in committed training corpus/);

    // Attempt 4: Even if the lab scores 8/8, finalizeCertification MUST reject because cleanSplitVerified != canaryCount!
    await sim.submitEvalBatch(
      'helix',
      leakedModel.modelRunId,
      buildEvalBatchWitnesses(sim, fixture, leakedModel.answers, 0)
    );
    await sim.submitEvalBatch(
      'helix',
      leakedModel.modelRunId,
      buildEvalBatchWitnesses(sim, fixture, leakedModel.answers, 4)
    );
    await expect(sim.finalizeCertification('helix', leakedModel.modelRunId, 10000n)).rejects.toThrow(
      /all contamination-free canary proofs must complete/
    );
  });

  it('rejects replaying the same canary twice via unlinkable canaryNullifiers', async () => {
    const { fixture, sim } = await deployActiveMedGuard();
    const cleanModel = fixture.models[0];
    const corpusTree = new SortedCorpusTree(cleanModel.trainingDocuments);

    await sim.registerModelRun(
      'helix',
      cleanModel.modelRunId,
      cleanModel.modelWeightsHash,
      corpusTree.root,
      BigInt(corpusTree.size)
    );

    const proof0 = corpusTree.buildExclusionProof(
      fixture.canaries[0].canaryKey,
      fixture.canaries[0].canarySalt,
      sim.getCanaryMerklePath(fixture.canaries[0].commitment)
    );
    if (proof0.contaminated) throw new Error('Unexpected contamination');

    await sim.proveCanaryExclusion('helix', cleanModel.modelRunId, proof0.witness);
    await expect(
      sim.proveCanaryExclusion('helix', cleanModel.modelRunId, proof0.witness)
    ).rejects.toThrow(/canary already verified/);
  });

  it('rejects invalid exclusion modes, forged boundary indices, and fake canaries not in canaryTree', async () => {
    const { fixture, sim } = await deployActiveMedGuard();
    const cleanModel = fixture.models[0];
    const corpusTree = new SortedCorpusTree(cleanModel.trainingDocuments);
    await sim.registerModelRun(
      'helix',
      cleanModel.modelRunId,
      cleanModel.modelWeightsHash,
      corpusTree.root,
      BigInt(corpusTree.size)
    );

    const canary0 = fixture.canaries[0];
    const validPath = sim.getCanaryMerklePath(canary0.commitment);
    const validProof = corpusTree.buildExclusionProof(canary0.canaryKey, canary0.canarySalt, validPath);
    if (validProof.contaminated) throw new Error('Unexpected');

    // Invalid mode = 3
    await expect(
      sim.proveCanaryExclusion('helix', cleanModel.modelRunId, {
        ...validProof.witness,
        mode: 3n,
      })
    ).rejects.toThrow(/invalid exclusion proof mode/);

    // Forged mode = 1 (BELOW_MIN) using index 1 instead of index 0 -> derivePathIndex10 catches it!
    await expect(
      sim.proveCanaryExclusion('helix', cleanModel.modelRunId, {
        ...validProof.witness,
        mode: 1n,
        leftKey: corpusTree.entries[1].key,
        leftPath: corpusTree.getPath(1),
      })
    ).rejects.toThrow(/canary non-membership proof failed/);

    // Forged mode = 2 (ABOVE_MAX) using second-to-last leaf instead of corpusSize - 1!
    const canary2 = fixture.canaries[2];
    const path2 = sim.getCanaryMerklePath(canary2.commitment);
    await expect(
      sim.proveCanaryExclusion('helix', cleanModel.modelRunId, {
        canaryKey: canary2.canaryKey,
        canarySalt: canary2.canarySalt,
        canaryPath: path2,
        mode: 2n,
        leftKey: corpusTree.entries[corpusTree.size - 2].key,
        leftPath: corpusTree.getPath(corpusTree.size - 2),
        rightKey: corpusTree.entries[corpusTree.size - 2].key,
        rightPath: corpusTree.getPath(corpusTree.size - 2),
      })
    ).rejects.toThrow(/canary non-membership proof failed/);

    // Fake canary key not committed in canaryTree
    await expect(
      sim.proveCanaryExclusion('helix', cleanModel.modelRunId, {
        ...validProof.witness,
        canaryKey: 123456789n,
      })
    ).rejects.toThrow(/canary commitment mismatch/);
  });

  it('prevents cherry-picking / replaying easy eval items within a batch or across batches', async () => {
    const { fixture, sim } = await deployActiveMedGuard();
    const cleanModel = fixture.models[0];
    const corpusTree = new SortedCorpusTree(cleanModel.trainingDocuments);
    await sim.registerModelRun(
      'helix',
      cleanModel.modelRunId,
      cleanModel.modelWeightsHash,
      corpusTree.root,
      BigInt(corpusTree.size)
    );

    const batch0 = buildEvalBatchWitnesses(sim, fixture, cleanModel.answers, 0);

    // Duplicate item inside the same batch
    await expect(
      sim.submitEvalBatch('helix', cleanModel.modelRunId, [batch0[0], batch0[0], batch0[2], batch0[3]])
    ).rejects.toThrow(/duplicate evaluation item/);

    // Commit valid batch 0, then attempt to replay batch 0 instead of scoring batch 1!
    await sim.submitEvalBatch('helix', cleanModel.modelRunId, batch0);
    await expect(sim.submitEvalBatch('helix', cleanModel.modelRunId, batch0)).rejects.toThrow(
      /duplicate evaluation item/
    );
  });

  it('rejects fabricated eval items whose ground-truth answer was tampered with', async () => {
    const { fixture, sim } = await deployActiveMedGuard();
    const cleanModel = fixture.models[0];
    const corpusTree = new SortedCorpusTree(cleanModel.trainingDocuments);
    await sim.registerModelRun(
      'helix',
      cleanModel.modelRunId,
      cleanModel.modelWeightsHash,
      corpusTree.root,
      BigInt(corpusTree.size)
    );

    const batch0 = buildEvalBatchWitnesses(sim, fixture, cleanModel.answers, 0);
    const tampered: EvalItemWitness[] = [
      {
        ...batch0[0],
        answerHash: canonicalAnswerHash('fake-easy-answer'),
        modelAnswerHash: canonicalAnswerHash('fake-easy-answer'),
      },
      batch0[1],
      batch0[2],
      batch0[3],
    ];

    await expect(sim.submitEvalBatch('helix', cleanModel.modelRunId, tampered)).rejects.toThrow(
      /item commitment mismatch/
    );
  });

  it('rejects lying about claimedScoreBps by even +/- 1 basis point and enforces exact floor division', async () => {
    const { fixture, sim } = await deployActiveMedGuard();
    const cleanModel = fixture.models[0]; // 7/8 = 8750 bps
    const corpusTree = new SortedCorpusTree(cleanModel.trainingDocuments);
    await sim.registerModelRun(
      'helix',
      cleanModel.modelRunId,
      cleanModel.modelWeightsHash,
      corpusTree.root,
      BigInt(corpusTree.size)
    );

    for (const canary of fixture.canaries) {
      const p = corpusTree.buildExclusionProof(
        canary.canaryKey,
        canary.canarySalt,
        sim.getCanaryMerklePath(canary.commitment)
      );
      if (p.contaminated) throw new Error('Unexpected');
      await sim.proveCanaryExclusion('helix', cleanModel.modelRunId, p.witness);
    }

    // Premature finalize before scoring all items
    await expect(sim.finalizeCertification('helix', cleanModel.modelRunId, 0n)).rejects.toThrow(
      /all required evaluation items must be scored/
    );

    await sim.submitEvalBatch('helix', cleanModel.modelRunId, buildEvalBatchWitnesses(sim, fixture, cleanModel.answers, 0));
    await sim.submitEvalBatch('helix', cleanModel.modelRunId, buildEvalBatchWitnesses(sim, fixture, cleanModel.answers, 4));

    // +1 bps too high (8751)
    await expect(sim.finalizeCertification('helix', cleanModel.modelRunId, 8751n)).rejects.toThrow(
      /claimedScoreBps too high/
    );
    // -1 bps too low (8749)
    await expect(sim.finalizeCertification('helix', cleanModel.modelRunId, 8749n)).rejects.toThrow(
      /claimedScoreBps too low/
    );
    // Out of bounds (10001)
    await expect(sim.finalizeCertification('helix', cleanModel.modelRunId, 10001n)).rejects.toThrow(
      /claimedScoreBps out of bounds/
    );

    // Exact 8750 succeeds; second finalize rejected!
    expect(await sim.finalizeCertification('helix', cleanModel.modelRunId, 8750n)).toBe(true);
    await expect(sim.finalizeCertification('helix', cleanModel.modelRunId, 8750n)).rejects.toThrow(
      /already certified/
    );
  });

  it('enforces lab accreditation, modelRun ownership, duplicate disclosureId, and FROZEN benchmark immutability', async () => {
    const { fixture, sim } = await deployActiveMedGuard();
    const cleanModel = fixture.models[0];
    const corpusTree = new SortedCorpusTree(cleanModel.trainingDocuments);

    sim.registerActor('rogueLab', deterministicBytes32('rogue-lab-sk'));
    const otherLabComm = sim.registerActor('otherAccreditedLab', deterministicBytes32('other-lab-sk'));
    await sim.registerLab(otherLabComm);

    // Unaccredited lab cannot register a model run
    await expect(
      sim.registerModelRun('rogueLab', cleanModel.modelRunId, cleanModel.modelWeightsHash, corpusTree.root, BigInt(corpusTree.size))
    ).rejects.toThrow(/not an accredited AI lab/);

    // Invalid trainingCorpusSize (< 2 or > 1024) rejected
    await expect(
      sim.registerModelRun('helix', cleanModel.modelRunId, cleanModel.modelWeightsHash, corpusTree.root, 1n)
    ).rejects.toThrow(/trainingCorpusSize/);
    await expect(
      sim.registerModelRun('helix', cleanModel.modelRunId, cleanModel.modelWeightsHash, corpusTree.root, 1025n)
    ).rejects.toThrow(/trainingCorpusSize/);

    // Valid registration by helix; duplicate modelRunId rejected
    await sim.registerModelRun('helix', cleanModel.modelRunId, cleanModel.modelWeightsHash, corpusTree.root, BigInt(corpusTree.size));
    await expect(
      sim.registerModelRun('helix', cleanModel.modelRunId, cleanModel.modelWeightsHash, corpusTree.root, BigInt(corpusTree.size))
    ).rejects.toThrow(/modelRunId already registered/);

    // Another accredited lab cannot hijack helix's modelRunId
    const batch0 = buildEvalBatchWitnesses(sim, fixture, cleanModel.answers, 0);
    await expect(
      sim.submitEvalBatch('otherAccreditedLab', cleanModel.modelRunId, batch0)
    ).rejects.toThrow(/does not own this modelRunId/);

    // Cannot grant selective disclosure before certification
    const discId = deterministicBytes32('disc-1');
    const discWitness = {
      auditorPubKey: fixture.auditorPubKey,
      encryptedBundleHash: deterministicBytes32('enc-bundle'),
      disclosureSalt: deterministicBytes32('enc-salt'),
    };
    await expect(
      sim.grantSelectiveDisclosure('helix', cleanModel.modelRunId, discId, discWitness)
    ).rejects.toThrow(/certify model run before selective disclosure/);

    // Complete run & certify
    for (const canary of fixture.canaries) {
      const p = corpusTree.buildExclusionProof(canary.canaryKey, canary.canarySalt, sim.getCanaryMerklePath(canary.commitment));
      if (!p.contaminated) await sim.proveCanaryExclusion('helix', cleanModel.modelRunId, p.witness);
    }
    await sim.submitEvalBatch('helix', cleanModel.modelRunId, batch0);
    await sim.submitEvalBatch('helix', cleanModel.modelRunId, buildEvalBatchWitnesses(sim, fixture, cleanModel.answers, 4));
    await sim.finalizeCertification('helix', cleanModel.modelRunId, 8750n);

    // Duplicate disclosureId rejected
    await sim.grantSelectiveDisclosure('helix', cleanModel.modelRunId, discId, discWitness);
    await expect(
      sim.grantSelectiveDisclosure('helix', cleanModel.modelRunId, discId, discWitness)
    ).rejects.toThrow(/disclosureId already used/);

    // Freeze benchmark -> blocks new labs & new model runs, while still allowing selective disclosure of ALREADY certified runs!
    await sim.freezeBenchmark();
    expect(sim.getLedger().phase).toBe(BenchmarkPhase.FROZEN);

    await expect(
      sim.registerLab(deterministicBytes32('late-lab'))
    ).rejects.toThrow(/benchmark is frozen/);
    await expect(
      sim.registerModelRun('helix', deterministicBytes32('late-run'), cleanModel.modelWeightsHash, corpusTree.root, BigInt(corpusTree.size))
    ).rejects.toThrow(/benchmark is not ACTIVE/);

    // Existing certified run can still issue a fresh selective disclosure to a new regulator even after freeze!
    const discId2 = deterministicBytes32('disc-after-freeze');
    const postFreezeComm = await sim.grantSelectiveDisclosure('helix', cleanModel.modelRunId, discId2, discWitness);
    expect(postFreezeComm.length).toBe(32);
  });
});
