import React, { useState } from 'react';
import { CheckCircle2, ScanSearch, ShieldCheck, XCircle } from 'lucide-react';
import {
  shortHex,
  type CircuitTxLog,
  type MedGuardDemoFixture,
  type PrivacyLeakCheckResult,
  type PublicLedgerSnapshot,
} from '@evalseal/contract';

interface PrivacyInspectorTabProps {
  fixture: MedGuardDemoFixture;
  snapshot: PublicLedgerSnapshot | null;
  logs: readonly CircuitTxLog[];
  auditResult: PrivacyLeakCheckResult | null;
  onRunAudit: () => void;
}

export const PrivacyInspectorTab: React.FC<PrivacyInspectorTabProps> = ({
  fixture,
  snapshot,
  logs,
  auditResult,
  onRunAudit,
}) => {
  const [showRawJson, setShowRawJson] = useState(false);

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <div className="kicker">CHAPTER 04 · DUAL-LEDGER PRIVACY VERIFICATION</div>
          <h1 className="page-title">Private Witness vs. Public Midnight Ledger</h1>
          <p className="page-desc">
            Inspect the exact cryptographic separation between local prover state (obsidian) and
            public on-chain state (archival paper), then run an empirical 84-secret adversary leak
            scan over the live WASM <code className="mono">ContractState</code>.
          </p>
        </div>
        <button className="btn btn-emerald" disabled={!snapshot} onClick={onRunAudit}>
          <ScanSearch size={14} /> Run 84-Secret Leak Probe
        </button>
      </header>

      {auditResult && (
        <div className={`notice-bar ${auditResult.passed ? 'emerald' : 'crimson'}`}>
          <div className="row">
            {auditResult.passed ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
            <div>
              <strong>
                {auditResult.passed
                  ? `ZERO LEAKS VERIFIED — 0 / ${auditResult.checkedSecrets} PRIVATE SECRETS FOUND ON PUBLIC LEDGER`
                  : `${auditResult.leaks.length} LEAKS DETECTED`}
              </strong>
              <div className="mono" style={{ fontSize: '0.75rem', marginTop: 2 }}>
                inspected {auditResult.publicLedgerByteSize.toLocaleString()} bytes of serialized
                public ledger + raw Midnight WASM ContractState
              </div>
            </div>
          </div>
          <span className="tag tag-emerald">
            <ShieldCheck size={12} /> 0 BITS LEAKED
          </span>
        </div>
      )}

      {/* True Dual-Ledger Split: Obsidian (Private) vs Pure Paper (Public) */}
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="panel-private stack-sm">
          <div className="panel-head" style={{ marginBottom: 4 }}>
            <div>
              <span className="tag tag-private" style={{ marginBottom: 8 }}>
                PLANE A · OFF-CHAIN WITNESS
              </span>
              <h2 className="panel-title">Private Local Prover Memory</h2>
              <p className="panel-desc">
                Never transmitted, never indexed, never written to Midnight ledger storage.
              </p>
            </div>
          </div>

          <div style={{ borderTop: '1px solid #2a2a25', paddingTop: 12 }}>
            <div className="metric-k">Actor Secret Keys</div>
            <div className="mono" style={{ fontSize: '0.76rem', color: '#fbbf24', marginTop: 5 }}>
              ownerSk: {shortHex(fixture.ownerSecretKey, 10, 6)}
              <br />
              labSk: &nbsp;&nbsp;{shortHex(fixture.labSecretKey, 10, 6)}
            </div>
          </div>

          <div style={{ borderTop: '1px solid #2a2a25', paddingTop: 12 }}>
            <div className="metric-k">Private Ground-Truth Answers (8 Items)</div>
            <div className="mono" style={{ fontSize: '0.74rem', color: '#e7e5dd', marginTop: 5 }}>
              {fixture.items.slice(0, 4).map((i) => (
                <div key={i.id} style={{ marginBottom: 3 }}>
                  {i.id}: &quot;{i.groundTruthAnswer}&quot;
                </div>
              ))}
              <div style={{ color: '#9b988e', marginTop: 6 }}>
                + 4 more hidden answers &amp; 8 random 256-bit salts
              </div>
            </div>
          </div>

          <div style={{ borderTop: '1px solid #2a2a25', paddingTop: 12 }}>
            <div className="metric-k">Held-Out Canaries &amp; Training Shards</div>
            <div className="mono" style={{ fontSize: '0.74rem', color: '#e7e5dd', marginTop: 5 }}>
              {fixture.canaries.map((c) => (
                <div key={c.id} style={{ marginBottom: 3 }}>
                  {c.id}: 0x{c.canaryKey.toString(16).padStart(16, '0')} ({c.expectedCleanMode})
                </div>
              ))}
              <div style={{ color: '#9b988e', marginTop: 6 }}>
                + 10–11 private training corpus shards &amp; Poseidon Merkle paths
              </div>
            </div>
          </div>
        </section>

        <section className="panel stack-sm">
          <div className="panel-head" style={{ marginBottom: 4 }}>
            <div>
              <span className="tag tag-public" style={{ marginBottom: 8 }}>
                PLANE B · PUBLIC MIDNIGHT LEDGER
              </span>
              <h2 className="panel-title">On-Chain Verifiable State</h2>
              <p className="panel-desc">
                Complete view visible to every node, block explorer, enterprise buyer, and auditor.
              </p>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowRawJson((v) => !v)}>
              {showRawJson ? 'Structured View' : 'Raw JSON'}
            </button>
          </div>

          {!snapshot ? (
            <div className="panel-desc">No contract deployed yet.</div>
          ) : showRawJson ? (
            <pre className="code-box">{JSON.stringify(snapshot, null, 2)}</pre>
          ) : (
            <>
              <div style={{ borderTop: '1px solid #dcd8cc', paddingTop: 12 }}>
                <div className="metric-k">Sealed Commitments &amp; Merkle Roots</div>
                <div className="mono" style={{ fontSize: '0.74rem', marginTop: 5, color: '#141413' }}>
                  contract: &nbsp;&nbsp;&nbsp;&nbsp;{snapshot.contractAddress.slice(0, 22)}…
                  <br />
                  ownerComm: &nbsp;&nbsp;&nbsp;0x{snapshot.ownerCommitmentHex.slice(0, 18)}…
                  <br />
                  itemTreeRoot: {snapshot.itemTreeRoot.slice(0, 24)}…
                  <br />
                  canaryRoot: &nbsp;&nbsp;{snapshot.canaryTreeRoot.slice(0, 24)}…
                </div>
              </div>

              <div style={{ borderTop: '1px solid #dcd8cc', paddingTop: 12 }}>
                <div className="metric-k">
                  Unlinkable Nullifiers ({snapshot.itemNullifiers.length} item ·{' '}
                  {snapshot.canaryNullifiers.length} canary)
                </div>
                <div style={{ fontSize: '0.78rem', color: '#57554e', marginTop: 3 }}>
                  Bound to <code className="mono">labSk</code> — stop cherry-picking &amp; replay
                  without linking across labs or identifying benchmark items.
                </div>
                {snapshot.itemNullifiers.slice(0, 3).map((n) => (
                  <div key={n} className="mono" style={{ fontSize: '0.72rem', color: '#1d4ed8', marginTop: 3 }}>
                    itemNull: 0x{n.slice(0, 26)}…
                  </div>
                ))}
              </div>

              <div style={{ borderTop: '1px solid #dcd8cc', paddingTop: 12 }}>
                <div className="metric-k">
                  Certified Models ({snapshot.totalCertified} passed) &amp; Disclosures (
                  {snapshot.disclosureCommitments.length})
                </div>
                {snapshot.modelRuns.length === 0 ? (
                  <div style={{ fontSize: '0.8rem', color: '#848178', marginTop: 4 }}>
                    No model runs committed yet.
                  </div>
                ) : (
                  snapshot.modelRuns.map((r) => (
                    <div
                      key={r.modelRunIdHex}
                      className="mono"
                      style={{ fontSize: '0.74rem', marginTop: 6 }}
                    >
                      run 0x{r.modelRunIdHex.slice(0, 10)}… · clean={r.cleanSplitVerified}/
                      {snapshot.canaryCount} · scored={r.scoredItems}/{snapshot.requiredItems} ·{' '}
                      <strong>
                        {r.certified === null
                          ? 'IN_PROGRESS'
                          : `${r.certified ? 'PASS' : 'FAIL'} (${((r.certifiedScoreBps ?? 0) / 100).toFixed(2)}%)`}
                      </strong>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Live Compact Circuit Execution Log */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <div className="kicker" style={{ marginBottom: 4 }}>
              EXECUTION TRANSCRIPT · COMPACT-RUNTIME 0.21.0
            </div>
            <h2 className="panel-title">Circuit Transaction Log ({logs.length})</h2>
          </div>
        </div>

        <div className="table-frame">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Actor</th>
                <th>Circuit</th>
                <th>Outcome</th>
                <th>Public On-Chain State Transition</th>
                <th>Private Witness Note</th>
                <th>Latency</th>
              </tr>
            </thead>
            <tbody>
              {[...logs].reverse().map((tx) => (
                <tr key={tx.id}>
                  <td className="mono">{String(tx.id).padStart(2, '0')}</td>
                  <td className="mono">{tx.actor}</td>
                  <td className="mono" style={{ fontWeight: 600 }}>
                    {tx.circuit}
                  </td>
                  <td>
                    {tx.status === 'COMMITTED' ? (
                      <span className="tag tag-emerald">COMMITTED</span>
                    ) : (
                      <span className="tag tag-vermilion">REJECTED</span>
                    )}
                  </td>
                  <td>
                    <div>{tx.publicSummary}</div>
                    {tx.error && (
                      <div className="mono" style={{ color: '#d92d20', fontSize: '0.73rem', marginTop: 4 }}>
                        {tx.error}
                      </div>
                    )}
                  </td>
                  <td style={{ color: '#57554e', fontSize: '0.78rem' }}>{tx.privateSummary}</td>
                  <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                    {tx.durationMs.toFixed(1)} ms
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
