// SPDX-License-Identifier: Apache-2.0
// Non-terminating floor-division precision tests, VK verification, and Lace provider fallback tests.

import { describe, expect, it } from 'vitest';
import {
  EvalSealSimulator,
  MIDNIGHT_PREPROD_CONFIG,
  SortedCorpusTree,
  canonicalAnswerHash,
  connectMidnightWallet,
  createMedGuardDemoFixture,
  detectLaceWallet,
  deterministicBytes32,
  expectedVk,
  pureCircuits,
  type EvalItemWitness,
} from '../index.js';

describe('EvalSeal Precision Math, Verifier Keys & Wallet Providers', () => {
  it('enforces exact integer floor division on non-terminating fractions (e.g., 5/12 = 4166 bps)', async () => {
    const fixture = createMedGuardDemoFixture();
    // 3 batches x 4 items = 12 items; 5/12 = 41.6666...% -> exact floor bps = 4166
    const sim = await EvalSealSimulator.deploy({
      benchmarkId: deterministicBytes32('bench:precision-12'),
      benchmarkName: 'Precision Floor-Division Test Benchmark',
      passThresholdBps: 4166n,
      requiredBatches: 3n,
      canaryCount: 1n,
      ownerSecretKey: fixture.ownerSecretKey,
    });

    const benchId = deterministicBytes32('bench:precision-12');
    const items = Array.from({ length: 12 }, (_, i) => {
      const qh = deterministicBytes32(`q:${i}`);
      const ah = canonicalAnswerHash(`ans-${i}`);
      const salt = deterministicBytes32(`salt:${i}`);
      const comm = pureCircuits.computeEvalItemCommitment(benchId, qh, ah, salt);
      return { qh, ah, salt, comm };
    });
    for (const item of items) await sim.commitEvalItem(item.comm);

    const canaryKey = 0x0100_0000_0000_0001n;
    const canarySalt = deterministicBytes32('c-salt');
    const canaryComm = pureCircuits.computeCanaryCommitment(benchId, canaryKey, canarySalt);
    await sim.commitCanary(canaryComm);
    await sim.activateBenchmark();

    const labComm = sim.registerActor('lab', fixture.labSecretKey);
    await sim.registerLab(labComm);

    const corpus = new SortedCorpusTree(fixture.models[0].trainingDocuments);
    const runId = deterministicBytes32('run:5-of-12');
    await sim.registerModelRun('lab', runId, deterministicBytes32('w'), corpus.root, BigInt(corpus.size));

    const ex = corpus.buildExclusionProof(canaryKey, canarySalt, sim.getCanaryMerklePath(canaryComm));
    if (ex.contaminated) throw new Error('Unexpected contamination');
    await sim.proveCanaryExclusion('lab', runId, ex.witness);

    // Score 5 correct out of 12 (indices 0,1,2,3,4 correct; 5..11 wrong)
    for (let b = 0; b < 3; b++) {
      const batch: EvalItemWitness[] = items.slice(b * 4, b * 4 + 4).map((item, j) => {
        const globalIdx = b * 4 + j;
        return {
          questionHash: item.qh,
          answerHash: item.ah,
          itemSalt: item.salt,
          modelAnswerHash: globalIdx < 5 ? item.ah : canonicalAnswerHash('wrong'),
          merklePath: sim.getItemMerklePath(item.comm),
        };
      });
      await sim.submitEvalBatch('lab', runId, batch);
    }

    // 4167 rounds UP and MUST be rejected; 4165 is too low and MUST be rejected; exact 4166 passes!
    await expect(sim.finalizeCertification('lab', runId, 4167n)).rejects.toThrow(/too high/);
    await expect(sim.finalizeCertification('lab', runId, 4165n)).rejects.toThrow(/too low/);
    expect(await sim.finalizeCertification('lab', runId, 4166n)).toBe(true);
    expect(sim.getLedger().certifiedScoreBps.lookup(runId)).toBe(4166n);
  });

  it('exports compiled Midnight verifier keys for all 10 impure circuits', () => {
    const circuits = Object.keys(expectedVk).sort();
    expect(circuits).toEqual([
      'activateBenchmark',
      'commitCanary',
      'commitEvalItem',
      'finalizeCertification',
      'freezeBenchmark',
      'grantSelectiveDisclosure',
      'proveCanaryExclusion',
      'registerLab',
      'registerModelRun',
      'submitEvalBatch',
    ]);
  });

  it('gracefully falls back to Local Midnight VM when Lace browser extension is absent', async () => {
    expect(detectLaceWallet()).toBeNull();
    const status = await connectMidnightWallet();
    expect(status.mode).toBe('LOCAL_MIDNIGHT_VM');
    expect(status.walletDetected).toBe(false);
    expect(status.serviceConfig.indexerUri).toBe(MIDNIGHT_PREPROD_CONFIG.indexerUri);
  });
});
