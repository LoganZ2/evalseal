import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Wallet } from 'lucide-react';
import {
  EvalSealSimulator,
  SortedCorpusTree,
  canonicalAnswerHash,
  connectMidnightWallet,
  createMedGuardDemoFixture,
  deterministicBytes32,
  type CircuitTxLog,
  type DemoModelScenario,
  type EvalItemWitness,
  type PrivacyLeakCheckResult,
  type PublicLedgerSnapshot,
  type WalletConnectionStatus,
} from '@evalseal/contract';
import { OverviewTab } from './components/OverviewTab';
import { BenchmarkStudioTab } from './components/BenchmarkStudioTab';
import { LabProverTab } from './components/LabProverTab';
import { PrivacyInspectorTab } from './components/PrivacyInspectorTab';
import { PitchDeckTab } from './components/PitchDeckTab';

type TabKey = 'overview' | 'studio' | 'lab' | 'inspector' | 'slides';

const CHAPTERS: ReadonlyArray<{
  key: TabKey;
  num: string;
  label: string;
  sub: string;
}> = [
  { key: 'overview', num: '01', label: 'Protocol Brief', sub: 'Guided demo & matrix' },
  { key: 'studio', num: '02', label: 'Owner Vault', sub: 'Private items & canaries' },
  { key: 'lab', num: '03', label: 'Lab Prover', sub: 'Sorted Merkle & attacks' },
  { key: 'inspector', num: '04', label: 'Dual Ledger', sub: '84-secret leak audit' },
  { key: 'slides', num: '05', label: 'Dossier Deck', sub: '8-slide pitch deck' },
];

export const App: React.FC = () => {
  const fixture = useMemo(() => createMedGuardDemoFixture(), []);
  const simRef = useRef<EvalSealSimulator | null>(null);

  const [tab, setTab] = useState<TabKey>('overview');
  const [snapshot, setSnapshot] = useState<PublicLedgerSnapshot | null>(null);
  const [logs, setLogs] = useState<readonly CircuitTxLog[]>([]);
  const [busy, setBusy] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState<string>(fixture.models[0].id);
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'emerald' | 'crimson' | 'indigo';
    text: string;
  } | null>(null);
  const [lastAttackError, setLastAttackError] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<PrivacyLeakCheckResult | null>(null);
  const [wallet, setWallet] = useState<WalletConnectionStatus | null>(null);

  const syncState = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    setSnapshot(sim.getPublicLedgerSnapshot());
    setLogs([...sim.getTxLogs()]);
  }, []);

  const deployFresh = useCallback(async (): Promise<EvalSealSimulator> => {
    const sim = await EvalSealSimulator.deploy({
      benchmarkId: fixture.benchmarkId,
      benchmarkName: fixture.benchmarkName,
      passThresholdBps: fixture.passThresholdBps,
      requiredBatches: fixture.requiredBatches,
      canaryCount: fixture.canaryCount,
      ownerSecretKey: fixture.ownerSecretKey,
    });
    sim.registerActor('helix', fixture.labSecretKey);
    simRef.current = sim;
    setAuditResult(null);
    setLastAttackError(null);
    setSnapshot(sim.getPublicLedgerSnapshot());
    setLogs([...sim.getTxLogs()]);
    return sim;
  }, [fixture]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setBusy(true);
        const w = await connectMidnightWallet();
        if (!cancelled) setWallet(w);
        await deployFresh();
      } catch (err) {
        if (!cancelled) {
          setStatusBanner({
            tone: 'crimson',
            text: `Runtime initialization failed: ${err instanceof Error ? err.message : String(err)}`,
          });
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deployFresh]);

  const handleConnectWallet = async () => {
    try {
      const w = await connectMidnightWallet();
      setWallet(w);
      setStatusBanner({ tone: w.walletDetected ? 'emerald' : 'indigo', text: w.note });
    } catch (err) {
      setStatusBanner({
        tone: 'crimson',
        text: `Wallet connection failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  const withBusy = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      syncState();
      setBusy(false);
    }
  };

  const ensureBenchmarkActive = async (): Promise<EvalSealSimulator> => {
    let sim = simRef.current ?? (await deployFresh());
    const snap = sim.getPublicLedgerSnapshot();
    if (snap.phase === 'FROZEN') {
      sim = await deployFresh();
    }
    const cur = sim.getPublicLedgerSnapshot();
    if (cur.phase === 'SETUP') {
      const existingItems = new Set(cur.committedItemCommitments);
      for (const item of fixture.items) {
        const hex = Array.from(item.commitment)
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        if (!existingItems.has(hex)) {
          await sim.commitEvalItem(item.commitment);
        }
      }
      const existingCanaries = new Set(cur.committedCanaryCommitments);
      for (const canary of fixture.canaries) {
        const hex = Array.from(canary.commitment)
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        if (!existingCanaries.has(hex)) {
          await sim.commitCanary(canary.commitment);
        }
      }
      await sim.activateBenchmark();
    }
    if (sim.getPublicLedgerSnapshot().registeredLabs.length === 0) {
      const labComm = sim.getActorLabCommitment('helix');
      await sim.registerLab(labComm);
    }
    return sim;
  };

  const buildBatch = (
    sim: EvalSealSimulator,
    model: DemoModelScenario,
    batchIndex: 0 | 1
  ): EvalItemWitness[] => {
    const start = batchIndex * 4;
    return fixture.items.slice(start, start + 4).map((item, j) => ({
      questionHash: item.questionHash,
      answerHash: item.answerHash,
      itemSalt: item.itemSalt,
      modelAnswerHash: canonicalAnswerHash(model.answers[start + j]),
      merklePath: sim.getItemMerklePath(item.commitment),
    }));
  };

  const runAdversaryAudit = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    const secrets: Array<{ label: string; value: Uint8Array | bigint | string }> = [
      { label: 'ownerSecretKey', value: fixture.ownerSecretKey },
      { label: 'labSecretKey', value: fixture.labSecretKey },
      { label: 'auditorPubKey', value: fixture.auditorPubKey },
      { label: 'encryptedBundleHash', value: deterministicBytes32('bundle:helix-clean-7b') },
      { label: 'disclosureSalt', value: deterministicBytes32('disclosure-salt:helix-clean-7b') },
    ];
    for (const item of fixture.items) {
      secrets.push(
        { label: `${item.id}:question`, value: item.question },
        { label: `${item.id}:answer`, value: item.groundTruthAnswer },
        { label: `${item.id}:questionHash`, value: item.questionHash },
        { label: `${item.id}:answerHash`, value: item.answerHash },
        { label: `${item.id}:itemSalt`, value: item.itemSalt }
      );
    }
    for (const canary of fixture.canaries) {
      secrets.push(
        { label: `${canary.id}:phrase`, value: canary.canaryPhrase },
        { label: `${canary.id}:key`, value: canary.canaryKey },
        { label: `${canary.id}:salt`, value: canary.canarySalt }
      );
    }
    const cleanCorpus = new SortedCorpusTree(fixture.models[0].trainingDocuments);
    for (const entry of cleanCorpus.entries) {
      secrets.push(
        { label: `${entry.id}:label`, value: entry.label },
        { label: `${entry.id}:key`, value: entry.key },
        { label: `${entry.id}:leaf`, value: entry.leaf }
      );
    }
    setAuditResult(sim.runAdversaryLeakAudit(secrets));
  }, [fixture]);

  // ── Guided Demos ────────────────────────────────────────────────────────────

  const handleRunCleanDemo = () =>
    withBusy(async () => {
      setLastAttackError(null);
      const sim = await deployFresh();
      await ensureBenchmarkActive();
      const model = fixture.models[0];
      setSelectedModelId(model.id);

      const corpus = new SortedCorpusTree(model.trainingDocuments);
      await sim.registerModelRun(
        'helix',
        model.modelRunId,
        model.modelWeightsHash,
        corpus.root,
        BigInt(corpus.size)
      );
      for (const canary of fixture.canaries) {
        const proof = corpus.buildExclusionProof(
          canary.canaryKey,
          canary.canarySalt,
          sim.getCanaryMerklePath(canary.commitment)
        );
        if (!proof.contaminated) {
          await sim.proveCanaryExclusion('helix', model.modelRunId, proof.witness);
        }
      }
      await sim.submitEvalBatch('helix', model.modelRunId, buildBatch(sim, model, 0));
      await sim.submitEvalBatch('helix', model.modelRunId, buildBatch(sim, model, 1));
      await sim.finalizeCertification('helix', model.modelRunId, BigInt(model.expectedScoreBps));
      await sim.grantSelectiveDisclosure(
        'helix',
        model.modelRunId,
        deterministicBytes32('disclosure:fda-demo'),
        {
          auditorPubKey: fixture.auditorPubKey,
          encryptedBundleHash: deterministicBytes32('bundle:helix-clean-7b'),
          disclosureSalt: deterministicBytes32('disclosure-salt:helix-clean-7b'),
        }
      );

      syncState();
      runAdversaryAudit();
      setStatusBanner({
        tone: 'emerald',
        text: 'Clean-split certification complete: HelixMed-Clean-7B proved all 3 canary exclusions, scored 7/8 (87.50% PASS) across 2 private ZK batches, issued an FDA selective disclosure, and passed the 84-secret zero-leakage scan.',
      });
      setTab('inspector');
    });

  const handleRunContaminationDemo = () =>
    withBusy(async () => {
      setLastAttackError(null);
      const sim = await ensureBenchmarkActive();
      const model = fixture.models[1];
      setSelectedModelId(model.id);
      const corpus = new SortedCorpusTree(model.trainingDocuments);

      const alreadyRegistered = sim
        .getPublicLedgerSnapshot()
        .modelRuns.some(
          (r) =>
            r.modelRunIdHex ===
            Array.from(model.modelRunId)
              .map((b) => b.toString(16).padStart(2, '0'))
              .join('')
        );

      if (!alreadyRegistered) {
        await sim.registerModelRun(
          'helix',
          model.modelRunId,
          model.modelWeightsHash,
          corpus.root,
          BigInt(corpus.size)
        );
      }

      const p0 = corpus.buildExclusionProof(
        fixture.canaries[0].canaryKey,
        fixture.canaries[0].canarySalt,
        sim.getCanaryMerklePath(fixture.canaries[0].commitment)
      );
      if (!p0.contaminated) {
        try {
          await sim.proveCanaryExclusion('helix', model.modelRunId, p0.witness);
        } catch {
          // already proven
        }
      }

      const p1 = corpus.buildExclusionProof(
        fixture.canaries[1].canaryKey,
        fixture.canaries[1].canarySalt,
        sim.getCanaryMerklePath(fixture.canaries[1].commitment)
      );
      if (p1.contaminated) {
        try {
          await sim.proveCanaryExclusion('helix', model.modelRunId, p1.forgedWitness);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          setLastAttackError(msg);
          setStatusBanner({
            tone: 'crimson',
            text: `Contamination caught on-chain: ShortcutMed-Leaked-7B contains Canary CAN-02 at leaf #${p1.leakedIndex}. proveCanaryExclusion rejected the forged proof — certification is cryptographically blocked.`,
          });
        }
      }
      setTab('lab');
    });

  // ── Manual Circuit Handlers ─────────────────────────────────────────────────

  const handleCommitAllItems = () =>
    withBusy(async () => {
      const sim = simRef.current!;
      for (const item of fixture.items) await sim.commitEvalItem(item.commitment);
      setStatusBanner({
        tone: 'emerald',
        text: `Sealed ${fixture.items.length} hiding item commitments into itemTree<10>.`,
      });
    });

  const handleCommitAllCanaries = () =>
    withBusy(async () => {
      const sim = simRef.current!;
      for (const canary of fixture.canaries) await sim.commitCanary(canary.commitment);
      setStatusBanner({
        tone: 'emerald',
        text: `Sealed ${fixture.canaries.length} hiding canary commitments into canaryTree<6>.`,
      });
    });

  const handleActivate = () =>
    withBusy(async () => {
      await simRef.current!.activateBenchmark();
      setStatusBanner({ tone: 'emerald', text: 'Benchmark transitioned: SETUP → ACTIVE.' });
    });

  const handleRegisterLab = () =>
    withBusy(async () => {
      const sim = simRef.current!;
      await sim.registerLab(sim.getActorLabCommitment('helix'));
      setStatusBanner({ tone: 'emerald', text: 'Accredited Helix AI Research via ownerSk ZK proof.' });
    });

  const handleFreeze = () =>
    withBusy(async () => {
      await simRef.current!.freezeBenchmark();
      setStatusBanner({ tone: 'indigo', text: 'Benchmark transitioned: ACTIVE → FROZEN.' });
    });

  const handleRegisterModelRun = (model: DemoModelScenario) =>
    withBusy(async () => {
      setLastAttackError(null);
      const sim = simRef.current!;
      const corpus = new SortedCorpusTree(model.trainingDocuments);
      await sim.registerModelRun(
        'helix',
        model.modelRunId,
        model.modelWeightsHash,
        corpus.root,
        BigInt(corpus.size)
      );
      setStatusBanner({
        tone: 'emerald',
        text: `Committed ${model.name} weights hash and depth-10 training corpus root (${corpus.size} leaves).`,
      });
    });

  const handleProveCanary = (model: DemoModelScenario, canaryIndex: number) =>
    withBusy(async () => {
      setLastAttackError(null);
      const sim = simRef.current!;
      const corpus = new SortedCorpusTree(model.trainingDocuments);
      const canary = fixture.canaries[canaryIndex];
      const proof = corpus.buildExclusionProof(
        canary.canaryKey,
        canary.canarySalt,
        sim.getCanaryMerklePath(canary.commitment)
      );
      try {
        await sim.proveCanaryExclusion(
          'helix',
          model.modelRunId,
          proof.contaminated ? proof.forgedWitness : proof.witness
        );
        setStatusBanner({
          tone: 'emerald',
          text: `Verified ${canary.id} exclusion in ZK (${!proof.contaminated ? proof.modeLabel : ''}).`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setLastAttackError(msg);
        setStatusBanner({ tone: 'crimson', text: `Circuit rejected proof: ${msg}` });
      }
    });

  const handleProveAllCanaries = (model: DemoModelScenario) =>
    withBusy(async () => {
      setLastAttackError(null);
      const sim = simRef.current!;
      const corpus = new SortedCorpusTree(model.trainingDocuments);
      for (const canary of fixture.canaries) {
        const proof = corpus.buildExclusionProof(
          canary.canaryKey,
          canary.canarySalt,
          sim.getCanaryMerklePath(canary.commitment)
        );
        try {
          await sim.proveCanaryExclusion(
            'helix',
            model.modelRunId,
            proof.contaminated ? proof.forgedWitness : proof.witness
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (!msg.includes('canary already verified')) {
            setLastAttackError(msg);
            setStatusBanner({ tone: 'crimson', text: `Aborted at ${canary.id}: ${msg}` });
            return;
          }
        }
      }
      setStatusBanner({
        tone: 'emerald',
        text: `All ${fixture.canaries.length} held-out canaries proven absent from ${model.name}'s training corpus.`,
      });
    });

  const handleSubmitBatch = (model: DemoModelScenario, batchIndex: 0 | 1) =>
    withBusy(async () => {
      setLastAttackError(null);
      const sim = simRef.current!;
      const passes = await sim.submitEvalBatch(
        'helix',
        model.modelRunId,
        buildBatch(sim, model, batchIndex)
      );
      setStatusBanner({
        tone: 'emerald',
        text: `Batch #${batchIndex + 1} committed: ${passes}/4 passed (individual grades stayed private).`,
      });
    });

  const handleFinalize = (model: DemoModelScenario, cheatOffsetBps = 0) =>
    withBusy(async () => {
      setLastAttackError(null);
      const sim = simRef.current!;
      const claimed = BigInt(model.expectedScoreBps + cheatOffsetBps);
      try {
        const passed = await sim.finalizeCertification('helix', model.modelRunId, claimed);
        setStatusBanner({
          tone: passed ? 'emerald' : 'indigo',
          text: `${model.name} certified: ${passed ? 'PASS' : 'FAIL'} at ${(Number(claimed) / 100).toFixed(2)}%.`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setLastAttackError(msg);
        setStatusBanner({ tone: 'crimson', text: `finalizeCertification rejected: ${msg}` });
      }
    });

  const handleGrantDisclosure = (model: DemoModelScenario) =>
    withBusy(async () => {
      setLastAttackError(null);
      const sim = simRef.current!;
      const discId = deterministicBytes32(`disclosure:${model.id}:${Date.now()}`);
      await sim.grantSelectiveDisclosure('helix', model.modelRunId, discId, {
        auditorPubKey: fixture.auditorPubKey,
        encryptedBundleHash: deterministicBytes32(`bundle:${model.id}`),
        disclosureSalt: deterministicBytes32(`salt:${model.id}`),
      });
      setStatusBanner({
        tone: 'emerald',
        text: `Published selective disclosure commitment for ${model.name} (FDA Digital Health auditor).`,
      });
    });

  const phaseLedClass =
    snapshot?.phase === 'ACTIVE'
      ? 'led-emerald'
      : snapshot?.phase === 'FROZEN'
        ? 'led-cobalt'
        : 'led-amber';

  return (
    <div className="dossier-shell">
      {/* Left Fixed Obsidian Instrument Spine (NO generic top headerbar!) */}
      <aside className="spine">
        <div>
          <div className="spine-specimen">
            <div className="specimen-line">
              <span className="specimen-wordmark">
                EVAL<span className="specimen-slash">/</span>SEAL
              </span>
              <span>V1.0</span>
            </div>
            <div className="specimen-line">
              <span>COMPACT SPEC</span>
              <span>0.28 / 0.36.1</span>
            </div>
            <div className="specimen-line">
              <span>LEDGER PLANE</span>
              <span>MIDNIGHT ZK</span>
            </div>
          </div>

          <div className="telemetry-block" aria-label="Live Midnight VM Telemetry">
            <div className="telemetry-row">
              <span className="telemetry-k">Phase</span>
              <span className="telemetry-v">
                <span className={`led ${phaseLedClass}`} />
                {snapshot?.phase ?? 'INIT'}
              </span>
            </div>
            <div className="telemetry-row">
              <span className="telemetry-k">Runtime</span>
              <span className="telemetry-v">WASM 0.21</span>
            </div>
            <div className="telemetry-row">
              <span className="telemetry-k">Circuits</span>
              <span className="telemetry-v">{String(logs.length).padStart(2, '0')} EXEC</span>
            </div>
            <div className="telemetry-row">
              <span className="telemetry-k">Leak Scan</span>
              <span className="telemetry-v">
                {auditResult ? (
                  <>
                    <span className={`led ${auditResult.passed ? 'led-emerald' : 'led-vermilion'}`} />
                    {auditResult.leaks.length}/{auditResult.checkedSecrets}
                  </>
                ) : (
                  'READY'
                )}
              </span>
            </div>
          </div>

          <nav className="chapter-nav" aria-label="Protocol Sections">
            <div className="chapter-heading">DOSSIER INDEX</div>
            {CHAPTERS.map((c) => (
              <button
                key={c.key}
                className={`chapter-btn ${tab === c.key ? 'active' : ''}`}
                onClick={() => setTab(c.key)}
              >
                <span className="chapter-num">{c.num}</span>
                <span>
                  <span className="chapter-label">{c.label}</span>
                  <span className="chapter-sub">{c.sub}</span>
                </span>
                <span className="mono" style={{ fontSize: '0.68rem', opacity: tab === c.key ? 1 : 0.3 }}>
                  {tab === c.key ? '●' : '→'}
                </span>
              </button>
            ))}
          </nav>
        </div>

        <div className="spine-footer">
          <button className="spine-wallet-btn" onClick={handleConnectWallet}>
            <span className="row" style={{ gap: 7 }}>
              <Wallet size={13} />
              {wallet?.walletDetected ? 'LACE CONNECTED' : 'LOCAL COMPACT VM'}
            </span>
            <span className={`led ${wallet?.walletDetected ? 'led-emerald' : 'led-cobalt'}`} />
          </button>

          <div className="spine-links">
            <a href="https://github.com/LoganZ2/evalseal" target="_blank" rel="noreferrer">
              GITHUB ↗
            </a>
            <a href="./slides.html" target="_blank" rel="noreferrer">
              DECK ↗
            </a>
            <span>APACHE-2.0</span>
          </div>
        </div>
      </aside>

      {/* Right Editorial Archival Paper Workspace */}
      <main className="canvas">
        {statusBanner && (
          <div className={`notice-bar ${statusBanner.tone}`}>
            <span>{statusBanner.text}</span>
            <button
              className="btn btn-ghost btn-sm"
              style={{ padding: '2px 8px', flexShrink: 0 }}
              onClick={() => setStatusBanner(null)}
            >
              ×
            </button>
          </div>
        )}

        {tab === 'overview' && (
          <OverviewTab
            snapshot={snapshot}
            busy={busy}
            onRunCleanDemo={handleRunCleanDemo}
            onRunContaminationDemo={handleRunContaminationDemo}
            onNavigate={setTab}
          />
        )}

        {tab === 'studio' && (
          <BenchmarkStudioTab
            fixture={fixture}
            snapshot={snapshot}
            busy={busy}
            onDeployFresh={() => withBusy(async () => { await deployFresh(); })}
            onCommitAllItems={handleCommitAllItems}
            onCommitAllCanaries={handleCommitAllCanaries}
            onActivate={handleActivate}
            onRegisterLab={handleRegisterLab}
            onFreeze={handleFreeze}
          />
        )}

        {tab === 'lab' && (
          <LabProverTab
            fixture={fixture}
            snapshot={snapshot}
            selectedModelId={selectedModelId}
            onSelectModel={(id) => {
              setSelectedModelId(id);
              setLastAttackError(null);
            }}
            busy={busy}
            lastAttackError={lastAttackError}
            onEnsureReadyForLab={() =>
              withBusy(async () => {
                await ensureBenchmarkActive();
                setStatusBanner({
                  tone: 'emerald',
                  text: 'Benchmark deployed, 8 items + 3 canaries sealed, activated, and Helix AI Research accredited.',
                });
              })
            }
            onRegisterModelRun={handleRegisterModelRun}
            onProveCanary={handleProveCanary}
            onProveAllCanaries={handleProveAllCanaries}
            onSubmitBatch={handleSubmitBatch}
            onFinalize={handleFinalize}
            onGrantDisclosure={handleGrantDisclosure}
          />
        )}

        {tab === 'inspector' && (
          <PrivacyInspectorTab
            fixture={fixture}
            snapshot={snapshot}
            logs={logs}
            auditResult={auditResult}
            onRunAudit={runAdversaryAudit}
          />
        )}

        {tab === 'slides' && <PitchDeckTab />}
      </main>
    </div>
  );
};
