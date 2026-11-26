import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  PlusCircle,
  RefreshCw,
  Snowflake,
  Unlock,
} from 'lucide-react';
import {
  bytesToHex,
  shortHex,
  type MedGuardDemoFixture,
  type PublicLedgerSnapshot,
} from '@evalseal/contract';

interface BenchmarkStudioTabProps {
  fixture: MedGuardDemoFixture;
  snapshot: PublicLedgerSnapshot | null;
  busy: boolean;
  onDeployFresh: () => Promise<void>;
  onCommitAllItems: () => Promise<void>;
  onCommitAllCanaries: () => Promise<void>;
  onActivate: () => Promise<void>;
  onRegisterLab: () => Promise<void>;
  onFreeze: () => Promise<void>;
}

export const BenchmarkStudioTab: React.FC<BenchmarkStudioTabProps> = ({
  fixture,
  snapshot,
  busy,
  onDeployFresh,
  onCommitAllItems,
  onCommitAllCanaries,
  onActivate,
  onRegisterLab,
  onFreeze,
}) => {
  const [revealSecrets, setRevealSecrets] = useState(false);

  const committedItemSet = new Set(snapshot?.committedItemCommitments ?? []);
  const committedCanarySet = new Set(snapshot?.committedCanaryCommitments ?? []);
  const allItemsCommitted = snapshot ? snapshot.committedItems === snapshot.requiredItems : false;
  const allCanariesCommitted = snapshot
    ? snapshot.committedCanaries === snapshot.canaryCount
    : false;
  const isLabRegistered = (snapshot?.registeredLabs.length ?? 0) > 0;

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <div className="kicker">CHAPTER 02 · BENCHMARK OWNER CONSOLE</div>
          <h1 className="page-title">{fixture.benchmarkName}</h1>
          <p className="page-desc">
            Owner circuits authenticate via private <code className="mono">ownerSk</code> witness.
            Only salted SHA-256 commitments enter Midnight&apos;s{' '}
            <code className="mono">itemTree</code> and <code className="mono">canaryTree</code>.
          </p>
        </div>
        <div className="row">
          <button className="btn btn-ghost btn-sm" onClick={() => setRevealSecrets((v) => !v)}>
            {revealSecrets ? <EyeOff size={13} /> : <Eye size={13} />}
            {revealSecrets ? 'Redact Vault' : 'Unmask Local Vault'}
          </button>
          <button className="btn btn-sm" disabled={busy} onClick={onDeployFresh}>
            <RefreshCw size={13} /> Reset &amp; Redeploy
          </button>
        </div>
      </header>

      {/* Ruled Telemetry Strip */}
      <section className="metric-strip">
        <div className="metric-cell">
          <div className="metric-k">Contract Phase</div>
          <div className="metric-v">{snapshot?.phase ?? 'OFFLINE'}</div>
          <div className="metric-note">
            Pass cutoff: {(Number(fixture.passThresholdBps) / 100).toFixed(2)}%
          </div>
        </div>
        <div className="metric-cell">
          <div className="metric-k">Eval Item Tree</div>
          <div className="metric-v">
            {snapshot?.committedItems ?? 0} / {Number(fixture.requiredBatches) * 4}
          </div>
          <div className="metric-note">
            root {snapshot ? `${snapshot.itemTreeRoot.slice(0, 14)}…` : '—'}
          </div>
        </div>
        <div className="metric-cell">
          <div className="metric-k">Canary Tree</div>
          <div className="metric-v">
            {snapshot?.committedCanaries ?? 0} / {Number(fixture.canaryCount)}
          </div>
          <div className="metric-note">
            root {snapshot ? `${snapshot.canaryTreeRoot.slice(0, 14)}…` : '—'}
          </div>
        </div>
        <div className="metric-cell">
          <div className="metric-k">Accredited Labs</div>
          <div className="metric-v">{snapshot?.registeredLabs.length ?? 0}</div>
          <div className="metric-note">Verified via ownerSk ZK proof</div>
        </div>
      </section>

      {/* Owner Circuit Execution Bar */}
      <section className="panel-warm">
        <div className="kicker" style={{ marginBottom: 12 }}>
          OWNER GOVERNANCE CIRCUITS (EXECUTE IN ORDER)
        </div>
        <div className="row">
          <button
            className="btn btn-ink btn-sm"
            disabled={busy || !snapshot || snapshot.phase !== 'SETUP' || allItemsCommitted}
            onClick={onCommitAllItems}
          >
            <PlusCircle size={14} /> 01 · commitEvalItem (×{fixture.items.length})
          </button>
          <button
            className="btn btn-ink btn-sm"
            disabled={busy || !snapshot || snapshot.phase !== 'SETUP' || allCanariesCommitted}
            onClick={onCommitAllCanaries}
          >
            <KeyRound size={14} /> 02 · commitCanary (×{fixture.canaries.length})
          </button>
          <button
            className="btn btn-emerald btn-sm"
            disabled={
              busy ||
              !snapshot ||
              snapshot.phase !== 'SETUP' ||
              !allItemsCommitted ||
              !allCanariesCommitted
            }
            onClick={onActivate}
          >
            <Unlock size={14} /> 03 · activateBenchmark
          </button>
          <button
            className="btn btn-sm"
            disabled={busy || !snapshot || snapshot.phase === 'FROZEN' || isLabRegistered}
            onClick={onRegisterLab}
          >
            <CheckCircle2 size={14} /> 04 · registerLab (Helix AI)
          </button>
          <button
            className="btn btn-ghost btn-sm"
            disabled={busy || !snapshot || snapshot.phase !== 'ACTIVE'}
            onClick={onFreeze}
          >
            <Snowflake size={14} /> freezeBenchmark
          </button>
        </div>
      </section>

      {/* Obsidian Private Ground-Truth Vault */}
      <section className="panel-private">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">
              Private Ground-Truth Evaluation Vault ({fixture.items.length} Clinical Items · 2 ZK
              Batches)
            </h2>
            <p className="panel-desc">
              Stored exclusively on the benchmark owner&apos;s machine. Hover any redacted answer or
              click &ldquo;Unmask Local Vault&rdquo; to inspect. Only the commitment column touches
              Midnight.
            </p>
          </div>
          <span className="tag tag-private">OFF-CHAIN · 0 BYTES PUBLIC</span>
        </div>

        <div className="table-frame">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Domain</th>
                <th>Private Clinical Vignette</th>
                <th>Private Ground-Truth Key</th>
                <th>On-Chain Commitment</th>
                <th>State</th>
              </tr>
            </thead>
            <tbody>
              {fixture.items.map((item) => {
                const committed = committedItemSet.has(bytesToHex(item.commitment));
                return (
                  <tr key={item.id}>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {item.id}
                    </td>
                    <td style={{ color: '#9b988e', whiteSpace: 'nowrap' }}>{item.category}</td>
                    <td style={{ maxWidth: 320 }}>{item.question}</td>
                    <td
                      className={revealSecrets ? 'mono' : 'mono redacted'}
                      style={{ color: '#fbbf24' }}
                    >
                      {item.groundTruthAnswer}
                    </td>
                    <td className="mono" style={{ color: '#93c5fd' }}>
                      {shortHex(item.commitment, 7, 5)}
                    </td>
                    <td>
                      {committed ? (
                        <span className="tag tag-emerald">Sealed</span>
                      ) : (
                        <span className="tag">Pending</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Held-Out Canaries */}
      <section className="panel-private">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">
              Held-Out Contamination Canaries ({fixture.canaries.length} Boundary Modes)
            </h2>
            <p className="panel-desc">
              Each canary sits in <code className="mono">canaryTree&lt;6&gt;</code> as a salted
              commitment. AI labs must prove sorted-Merkle exclusion for every canary without
              learning canary preimages on-chain.
            </p>
          </div>
          <span className="tag tag-private">canaryTree&lt;6&gt;</span>
        </div>

        <div className="table-frame">
          <table>
            <thead>
              <tr>
                <th>Canary</th>
                <th>Role</th>
                <th>Clean Proof Mode</th>
                <th>Private Uint128 Key</th>
                <th>On-Chain Commitment</th>
                <th>State</th>
              </tr>
            </thead>
            <tbody>
              {fixture.canaries.map((c) => {
                const committed = committedCanarySet.has(bytesToHex(c.commitment));
                return (
                  <tr key={c.id}>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {c.id}
                    </td>
                    <td>{c.label}</td>
                    <td>
                      <span className="tag tag-public">{c.expectedCleanMode}</span>
                    </td>
                    <td
                      className={revealSecrets ? 'mono' : 'mono redacted'}
                      style={{ color: '#fbbf24' }}
                    >
                      0x{c.canaryKey.toString(16).padStart(16, '0')}
                    </td>
                    <td className="mono" style={{ color: '#93c5fd' }}>
                      {shortHex(c.commitment, 7, 5)}
                    </td>
                    <td>
                      {committed ? (
                        <span className="tag tag-emerald">Sealed</span>
                      ) : (
                        <span className="tag">Pending</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
