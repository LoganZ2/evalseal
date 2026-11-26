import React, { useMemo } from 'react';
import {
  AlertOctagon,
  Award,
  CheckCircle2,
  FileKey2,
  Play,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  SortedCorpusTree,
  bytesToHex,
  shortHex,
  type DemoModelScenario,
  type MedGuardDemoFixture,
  type PublicLedgerSnapshot,
} from '@evalseal/contract';

interface LabProverTabProps {
  fixture: MedGuardDemoFixture;
  snapshot: PublicLedgerSnapshot | null;
  selectedModelId: string;
  onSelectModel: (id: string) => void;
  busy: boolean;
  lastAttackError: string | null;
  onEnsureReadyForLab: () => Promise<void>;
  onRegisterModelRun: (model: DemoModelScenario) => Promise<void>;
  onProveCanary: (model: DemoModelScenario, canaryIndex: number) => Promise<void>;
  onProveAllCanaries: (model: DemoModelScenario) => Promise<void>;
  onSubmitBatch: (model: DemoModelScenario, batchIndex: 0 | 1) => Promise<void>;
  onFinalize: (model: DemoModelScenario, cheatOffsetBps?: number) => Promise<void>;
  onGrantDisclosure: (model: DemoModelScenario) => Promise<void>;
}

export const LabProverTab: React.FC<LabProverTabProps> = ({
  fixture,
  snapshot,
  selectedModelId,
  onSelectModel,
  busy,
  lastAttackError,
  onEnsureReadyForLab,
  onRegisterModelRun,
  onProveCanary,
  onProveAllCanaries,
  onSubmitBatch,
  onFinalize,
  onGrantDisclosure,
}) => {
  const model = useMemo(
    () => fixture.models.find((m) => m.id === selectedModelId) ?? fixture.models[0],
    [fixture.models, selectedModelId]
  );

  const corpusTree = useMemo(
    () => new SortedCorpusTree(model.trainingDocuments),
    [model.trainingDocuments]
  );

  const runIdHex = bytesToHex(model.modelRunId);
  const onChainRun = snapshot?.modelRuns.find((r) => r.modelRunIdHex === runIdHex) ?? null;
  const benchmarkReady =
    snapshot?.phase === 'ACTIVE' && (snapshot?.registeredLabs.length ?? 0) > 0;

  const canaryAnalyses = useMemo(() => {
    const dummyPath = corpusTree.getPath(0);
    return fixture.canaries.map((c) => ({
      canary: c,
      analysis: corpusTree.buildExclusionProof(c.canaryKey, c.canarySalt, dummyPath),
    }));
  }, [corpusTree, fixture.canaries]);

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <div className="kicker">CHAPTER 03 · AI LAB PROVER &amp; ADVERSARIAL SANDBOX</div>
          <h1 className="page-title">Prove Clean Splits &amp; Stress-Test Attacks</h1>
          <p className="page-desc">
            Select a candidate model below to execute live compiled Compact circuits. Test the
            contaminated model or the +1 bps score cheat to observe direct on-chain ZK rejection.
          </p>
        </div>
        {!benchmarkReady && (
          <button className="btn btn-ink btn-sm" disabled={busy} onClick={onEnsureReadyForLab}>
            <Play size={13} /> Quick-Activate Benchmark &amp; Accredit Lab
          </button>
        )}
      </header>

      {/* Candidate Model Selector */}
      <section className="grid-3">
        {fixture.models.map((m) => {
          const active = m.id === model.id;
          const run = snapshot?.modelRuns.find((r) => r.modelRunIdHex === bytesToHex(m.modelRunId));
          const isContam = m.contaminatedCanaryId !== null;
          return (
            <button
              key={m.id}
              onClick={() => onSelectModel(m.id)}
              className={`model-card ${active ? 'selected' : ''} ${isContam ? 'contam' : ''}`}
            >
              <div>
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                  <strong style={{ fontSize: '0.94rem' }}>{m.name}</strong>
                  {isContam ? (
                    <span className="tag tag-vermilion">LEAKED CANARY</span>
                  ) : m.expectedOutcome === 'CERTIFIED_PASS' ? (
                    <span className="tag tag-emerald">CLEAN PASS</span>
                  ) : (
                    <span className="tag">CLEAN FAIL</span>
                  )}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#57554e' }}>{m.tagline}</div>
              </div>

              <div className="row" style={{ paddingTop: 8, borderTop: '1px solid #dcd8cc' }}>
                <span className="mono" style={{ fontSize: '0.72rem', color: '#57554e' }}>
                  CANARIES {run?.cleanSplitVerified ?? 0}/{Number(fixture.canaryCount)}
                </span>
                <span className="mono" style={{ fontSize: '0.72rem', color: '#57554e' }}>
                  · SCORED {run?.scoredItems ?? 0}/{Number(fixture.requiredBatches) * 4}
                </span>
                {run?.certified !== null && run?.certified !== undefined && (
                  <span className={`tag ${run.certified ? 'tag-emerald' : 'tag-vermilion'}`}>
                    {run.certified ? 'PASS' : 'FAIL'} {((run.certifiedScoreBps ?? 0) / 100).toFixed(2)}%
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </section>

      {lastAttackError && (
        <div className="notice-bar crimson">
          <div>
            <strong>
              <AlertOctagon size={14} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
              COMPACT CIRCUIT CRYPTOGRAPHICALLY REJECTED TRANSACTION
            </strong>
            <div className="mono" style={{ fontSize: '0.78rem', marginTop: 4 }}>
              {lastAttackError}
            </div>
          </div>
        </div>
      )}

      {/* Split Workspace: Execution Pipeline (Paper) vs Private Sorted Corpus Tree (Obsidian) */}
      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Left: Live Circuit Pipeline */}
        <section className="panel stack-sm">
          <div className="panel-head" style={{ marginBottom: 4 }}>
            <div>
              <div className="kicker" style={{ marginBottom: 4 }}>
                CIRCUIT EXECUTION PIPELINE
              </div>
              <h2 className="panel-title">{model.name}</h2>
              <p className="panel-desc mono" style={{ fontSize: '0.74rem' }}>
                runId {shortHex(model.modelRunId, 7, 5)} · corpusRoot{' '}
                {corpusTree.root.toString().slice(0, 14)}…
              </p>
            </div>
          </div>

          {/* 01 Register */}
          <div className="pipe-step">
            <div className="pipe-step-head">
              <div>
                <div className="metric-k">01 · Pre-Evaluation Commitment</div>
                <div style={{ fontSize: '0.82rem', color: '#57554e', marginTop: 3 }}>
                  Commit weights hash &amp; sorted training corpus root ({corpusTree.size} shards).
                </div>
              </div>
              <button
                className="btn btn-ink btn-sm"
                disabled={busy || !benchmarkReady || Boolean(onChainRun)}
                onClick={() => onRegisterModelRun(model)}
              >
                {onChainRun ? '✓ Registered' : 'registerModelRun'}
              </button>
            </div>
          </div>

          {/* 02 Canary Exclusions */}
          <div className="pipe-step">
            <div className="pipe-step-head" style={{ marginBottom: 10 }}>
              <div>
                <div className="metric-k">
                  02 · Canary Non-Membership ({onChainRun?.cleanSplitVerified ?? 0}/
                  {Number(fixture.canaryCount)})
                </div>
                <div style={{ fontSize: '0.8rem', color: '#57554e', marginTop: 2 }}>
                  Prove absence of every canary in <code className="mono">canaryTree</code>.
                </div>
              </div>
              <button
                className="btn btn-emerald btn-sm"
                disabled={
                  busy ||
                  !onChainRun ||
                  onChainRun.cleanSplitVerified === Number(fixture.canaryCount) ||
                  onChainRun.certified !== null
                }
                onClick={() => onProveAllCanaries(model)}
              >
                <ShieldCheck size={13} /> Prove All
              </button>
            </div>

            <div className="stack-sm" style={{ gap: 8 }}>
              {canaryAnalyses.map(({ canary, analysis }, idx) => (
                <div
                  key={canary.id}
                  className="row"
                  style={{
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    background: analysis.contaminated ? '#fef2f2' : '#ffffff',
                    border: `1px solid ${analysis.contaminated ? '#f5b4af' : '#dcd8cc'}`,
                  }}
                >
                  <div style={{ fontSize: '0.78rem' }}>
                    <strong className="mono">{canary.id}</strong>{' '}
                    {analysis.contaminated ? (
                      <span className="tag tag-vermilion">
                        LEAKED @ LEAF #{analysis.leakedIndex}
                      </span>
                    ) : (
                      <span className="tag tag-public">
                        M{analysis.mode} {analysis.modeLabel} [{analysis.leftIndex},
                        {analysis.rightIndex}]
                      </span>
                    )}
                  </div>
                  <button
                    className={`btn btn-sm ${analysis.contaminated ? 'btn-vermilion' : 'btn-ghost'}`}
                    disabled={busy || !onChainRun || onChainRun.certified !== null}
                    onClick={() => onProveCanary(model, idx)}
                  >
                    {analysis.contaminated ? 'Submit Forged Proof' : 'Prove'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 03 Batched Eval */}
          <div className="pipe-step">
            <div className="metric-k">
              03 · Batched ZK Evaluation ({onChainRun?.scoredItems ?? 0}/8 scored ·{' '}
              {onChainRun?.passedItems ?? 0} passed)
            </div>
            <div style={{ fontSize: '0.8rem', color: '#57554e', margin: '4px 0 10px' }}>
              4 items graded atomically in ZK — per-question results never touch the public ledger.
            </div>
            <div className="row">
              <button
                className="btn btn-ink btn-sm"
                disabled={
                  busy || !onChainRun || onChainRun.scoredItems >= 4 || onChainRun.certified !== null
                }
                onClick={() => onSubmitBatch(model, 0)}
              >
                {onChainRun && onChainRun.scoredItems >= 4
                  ? '✓ Batch #1 Committed'
                  : 'submitEvalBatch #1 (1–4)'}
              </button>
              <button
                className="btn btn-ink btn-sm"
                disabled={
                  busy ||
                  !onChainRun ||
                  onChainRun.scoredItems < 4 ||
                  onChainRun.scoredItems >= 8 ||
                  onChainRun.certified !== null
                }
                onClick={() => onSubmitBatch(model, 1)}
              >
                {onChainRun && onChainRun.scoredItems >= 8
                  ? '✓ Batch #2 Committed'
                  : 'submitEvalBatch #2 (5–8)'}
              </button>
            </div>
          </div>

          {/* 04 Finalize & 05 Selective Disclosure */}
          <div className="pipe-step">
            <div className="metric-k">04 &amp; 05 · Certification &amp; Auditor Disclosure</div>
            <div className="row" style={{ marginTop: 10 }}>
              <button
                className="btn btn-emerald btn-sm"
                disabled={busy || !onChainRun || onChainRun.certified !== null}
                onClick={() => onFinalize(model, 0)}
              >
                <Award size={13} /> finalize ({(model.expectedScoreBps / 100).toFixed(2)}%)
              </button>
              <button
                className="btn btn-vermilion-outline btn-sm"
                disabled={busy || !onChainRun || onChainRun.certified !== null}
                onClick={() => onFinalize(model, 1)}
              >
                <ShieldAlert size={13} /> Cheat +1 bps
              </button>
              <button
                className="btn btn-ghost btn-sm"
                disabled={busy || !onChainRun || onChainRun.certified === null}
                onClick={() => onGrantDisclosure(model)}
              >
                <FileKey2 size={13} /> FDA Disclosure
              </button>
            </div>

            {onChainRun && onChainRun.certified !== null && (
              <div
                className={`notice-bar ${onChainRun.certified ? 'emerald' : 'crimson'}`}
                style={{ marginTop: 12, marginBottom: 0 }}
              >
                <div className="row">
                  {onChainRun.certified ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                  <div>
                    <strong>
                      ON-CHAIN CERTIFICATION: {onChainRun.certified ? 'PASS' : 'FAIL'} (
                      {((onChainRun.certifiedScoreBps ?? 0) / 100).toFixed(2)}%)
                    </strong>
                    <div className="mono" style={{ fontSize: '0.74rem' }}>
                      threshold={(Number(fixture.passThresholdBps) / 100).toFixed(2)}% · cleanSplit=
                      {onChainRun.cleanSplitVerified}/{Number(fixture.canaryCount)}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Obsidian Private Sorted Training-Corpus Merkle Tree */}
        <section className="panel-private">
          <div className="panel-head">
            <div>
              <span className="tag tag-private" style={{ marginBottom: 8 }}>
                PRIVATE PROVER MEMORY · DEPTH 10
              </span>
              <h2 className="panel-title">
                Sorted Training-Corpus Merkle Tree ({corpusTree.size} Leaves)
              </h2>
              <p className="panel-desc">
                Document shards never leave the lab&apos;s machine. Dashed green markers indicate
                cryptographically proven adjacent non-membership gaps; red rows expose a leaked
                canary.
              </p>
            </div>
          </div>

          <div className="corpus-stack">
            {canaryAnalyses
              .filter((a) => !a.analysis.contaminated && a.analysis.mode === 1)
              .map(({ canary }) => (
                <div key={canary.id} className="corpus-gap">
                  <span>✓ {canary.id} · BELOW_MIN (mode=1, leftIdx=0)</span>
                  <span>0x{canary.canaryKey.toString(16).padStart(16, '0')}</span>
                </div>
              ))}

            {corpusTree.entries.map((entry) => {
              const isLeaked = canaryAnalyses.some(
                (a) => a.analysis.contaminated && a.analysis.leakedIndex === entry.index
              );
              const interiorAfter = canaryAnalyses.filter(
                (a) =>
                  !a.analysis.contaminated &&
                  a.analysis.mode === 0 &&
                  a.analysis.leftIndex === entry.index
              );
              return (
                <React.Fragment key={entry.id}>
                  <div className={`corpus-item ${isLeaked ? 'leaked' : ''}`}>
                    <div>
                      <span
                        className="mono"
                        style={{ color: isLeaked ? '#fca5a5' : '#9b988e', marginRight: 8 }}
                      >
                        [{String(entry.index).padStart(2, '0')}]
                      </span>
                      <span>{entry.label}</span>
                    </div>
                    <span className="mono" style={{ fontSize: '0.72rem', color: isLeaked ? '#fff' : '#d6d3c8' }}>
                      0x{entry.key.toString(16).padStart(16, '0')}
                    </span>
                  </div>
                  {interiorAfter.map(({ canary, analysis }) => (
                    <div key={canary.id} className="corpus-gap">
                      <span>
                        ✓ {canary.id} · INTERIOR_GAP (leaves #
                        {!analysis.contaminated ? analysis.leftIndex : ''} &amp; #
                        {!analysis.contaminated ? analysis.rightIndex : ''})
                      </span>
                      <span>0x{canary.canaryKey.toString(16).padStart(16, '0')}</span>
                    </div>
                  ))}
                </React.Fragment>
              );
            })}

            {canaryAnalyses
              .filter((a) => !a.analysis.contaminated && a.analysis.mode === 2)
              .map(({ canary }) => (
                <div key={canary.id} className="corpus-gap">
                  <span>
                    ✓ {canary.id} · ABOVE_MAX (mode=2, rightIdx={corpusTree.size - 1})
                  </span>
                  <span>0x{canary.canaryKey.toString(16).padStart(16, '0')}</span>
                </div>
              ))}
          </div>
        </section>
      </div>
    </div>
  );
};
