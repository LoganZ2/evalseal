import React from 'react';
import {
  ArrowRight,
  EyeOff,
  Play,
  ShieldAlert,
} from 'lucide-react';
import type { PublicLedgerSnapshot } from '@evalseal/contract';

interface OverviewTabProps {
  snapshot: PublicLedgerSnapshot | null;
  busy: boolean;
  onRunCleanDemo: () => Promise<void>;
  onRunContaminationDemo: () => Promise<void>;
  onNavigate: (tab: 'studio' | 'lab' | 'inspector' | 'slides') => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  snapshot,
  busy,
  onRunCleanDemo,
  onRunContaminationDemo,
  onNavigate,
}) => {
  const step1 = Boolean(snapshot);
  const step2 = Boolean(
    snapshot &&
      snapshot.committedItems === snapshot.requiredItems &&
      snapshot.committedCanaries === snapshot.canaryCount
  );
  const step3 = Boolean(snapshot && snapshot.phase !== 'SETUP');
  const step4 = Boolean(snapshot && snapshot.registeredLabs.length > 0);
  const step5 = Boolean(
    snapshot && snapshot.modelRuns.some((r) => r.cleanSplitVerified === snapshot.canaryCount)
  );
  const step6 = Boolean(snapshot && snapshot.modelRuns.some((r) => r.certified !== null));

  return (
    <div className="stack">
      {/* Asymmetric Editorial Masthead + Technical Protocol Schematic */}
      <section className="hero-grid">
        <div>
          <div className="kicker">
            <span className="kicker-dot" />
            MIDNIGHT NETWORK · COMPACT 0.28 · CLINICAL AI ASSURANCE
          </div>

          <h1 className="display-h1">
            Certify AI benchmark scores <em>without</em> exposing test answers, model weights, or
            training data.
          </h1>

          <p className="lead-copy">
            Public AI leaderboards suffer from silent <strong>training-set contamination</strong>,{' '}
            <strong>cherry-picking</strong>, and <strong>leaked ground-truth keys</strong>. EvalSeal
            splits evaluation across Midnight&apos;s dual ledger: private benchmark answers and
            training shards never leave local prover memory, while sorted-Merkle non-membership
            proofs and batched evaluation circuits publish an unforgeable certification score on
            chain.
          </p>

          <div className="row">
            <button className="btn btn-ink" disabled={busy} onClick={onRunCleanDemo}>
              <Play size={14} /> Run Clean-Split Demo
            </button>
            <button className="btn btn-vermilion-outline" disabled={busy} onClick={onRunContaminationDemo}>
              <ShieldAlert size={14} /> Catch Contamination Attack
            </button>
            <button className="btn btn-ghost" onClick={() => onNavigate('inspector')}>
              <EyeOff size={14} /> Dual-Ledger Audit <ArrowRight size={13} />
            </button>
          </div>
        </div>

        {/* Technical SVG Schematic (Succinct / Teenage Engineering geometry) */}
        <aside className="schematic-box">
          <div className="schematic-title">
            <span>FIG 01 · DUAL-LEDGER CIRCUIT BOUNDARY</span>
            <span>ZKIR-V3</span>
          </div>
          <svg
            viewBox="0 0 368 250"
            width="100%"
            style={{ display: 'block' }}
            aria-label="EvalSeal Dual-Ledger Architecture Schematic"
          >
            {/* Left Private Obsidian Zone */}
            <rect x="4" y="8" width="162" height="234" fill="#121210" stroke="#141413" strokeWidth="1" />
            <text x="16" y="28" fill="#f59e0b" fontFamily="IBM Plex Mono, monospace" fontSize="9" fontWeight="600">
              PRIVATE WITNESS (LOCAL)
            </text>
            <line x1="16" y1="36" x2="154" y2="36" stroke="#2c2c26" strokeWidth="1" />
            <text x="16" y="56" fill="#f3f1ea" fontFamily="IBM Plex Mono, monospace" fontSize="9.5">
              • Q&amp;A Ground Truth
            </text>
            <text x="16" y="74" fill="#f3f1ea" fontFamily="IBM Plex Mono, monospace" fontSize="9.5">
              • 256-bit Item Salts
            </text>
            <text x="16" y="92" fill="#f3f1ea" fontFamily="IBM Plex Mono, monospace" fontSize="9.5">
              • Per-Item Pass/Fail
            </text>
            <text x="16" y="110" fill="#f3f1ea" fontFamily="IBM Plex Mono, monospace" fontSize="9.5">
              • Held-Out Canaries
            </text>
            <text x="16" y="128" fill="#f3f1ea" fontFamily="IBM Plex Mono, monospace" fontSize="9.5">
              • Sorted Corpus Docs
            </text>
            <text x="16" y="146" fill="#f3f1ea" fontFamily="IBM Plex Mono, monospace" fontSize="9.5">
              • ownerSk / labSk
            </text>
            <rect x="16" y="168" width="138" height="58" fill="#1d1d19" stroke="#d92d20" strokeDasharray="3 2" />
            <text x="24" y="186" fill="#fca5a5" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fontWeight="600">
              IN-CIRCUIT CHECKS
            </text>
            <text x="24" y="201" fill="#d6d3c8" fontFamily="IBM Plex Mono, monospace" fontSize="7.6">
              leftKey &lt; canary &lt; rightKey
            </text>
            <text x="24" y="215" fill="#d6d3c8" fontFamily="IBM Plex Mono, monospace" fontSize="7.6">
              4-item batch sum (0..4)
            </text>

            {/* Center ZK Bridge Arrows */}
            <line x1="166" y1="78" x2="204" y2="78" stroke="#141413" strokeWidth="1.2" />
            <polygon points="204,74 211,78 204,82" fill="#141413" />
            <line x1="166" y1="138" x2="204" y2="138" stroke="#0b6e4f" strokeWidth="1.2" />
            <polygon points="204,134 211,138 204,142" fill="#0b6e4f" />
            <line x1="166" y1="196" x2="204" y2="196" stroke="#1d4ed8" strokeWidth="1.2" />
            <polygon points="204,192 211,196 204,200" fill="#1d4ed8" />
            <rect x="173" y="102" width="30" height="18" fill="#faf9f5" stroke="#141413" />
            <text x="180" y="114" fill="#141413" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fontWeight="700">
              ZK
            </text>

            {/* Right Public Midnight Ledger Zone */}
            <rect x="212" y="8" width="152" height="234" fill="#ffffff" stroke="#141413" strokeWidth="1" />
            <text x="224" y="28" fill="#1d4ed8" fontFamily="IBM Plex Mono, monospace" fontSize="9" fontWeight="600">
              PUBLIC LEDGER (CHAIN)
            </text>
            <line x1="224" y1="36" x2="352" y2="36" stroke="#dcd8cc" strokeWidth="1" />
            <text x="224" y="56" fill="#141413" fontFamily="IBM Plex Mono, monospace" fontSize="9.5">
              • itemTree&lt;10&gt; Root
            </text>
            <text x="224" y="74" fill="#141413" fontFamily="IBM Plex Mono, monospace" fontSize="9.5">
              • canaryTree&lt;6&gt; Root
            </text>
            <text x="224" y="92" fill="#141413" fontFamily="IBM Plex Mono, monospace" fontSize="9.5">
              • trainingCorpusRoot
            </text>
            <text x="224" y="110" fill="#141413" fontFamily="IBM Plex Mono, monospace" fontSize="9.5">
              • Unlinkable Nullifiers
            </text>
            <text x="224" y="128" fill="#0b6e4f" fontFamily="IBM Plex Mono, monospace" fontSize="9.5" fontWeight="600">
              • cleanSplitVerified
            </text>
            <text x="224" y="146" fill="#0b6e4f" fontFamily="IBM Plex Mono, monospace" fontSize="9.5" fontWeight="600">
              • certifiedScoreBps
            </text>
            <rect x="224" y="168" width="128" height="58" fill="#eefaf5" stroke="#0b6e4f" />
            <text x="232" y="186" fill="#0b6e4f" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fontWeight="700">
              PUBLICLY AUDITABLE
            </text>
            <text x="232" y="201" fill="#141413" fontFamily="IBM Plex Mono, monospace" fontSize="8">
              0 raw answers leaked
            </text>
            <text x="232" y="215" fill="#141413" fontFamily="IBM Plex Mono, monospace" fontSize="8">
              FDA selective receipt
            </text>
          </svg>
        </aside>
      </section>

      {/* Protocol State Rail */}
      <section>
        <div className="kicker" style={{ marginBottom: 10 }}>
          LIVE CONTRACT EXECUTION STATE · MEDGUARD CLINICAL SAFETY BENCHMARK V1.0
        </div>
        <div className="rail">
          {[
            { idx: '01', label: 'Deploy Sealed Contract', done: step1 },
            { idx: '02', label: 'Commit Items & Canaries', done: step2 },
            { idx: '03', label: 'Activate Benchmark', done: step3 },
            { idx: '04', label: 'Accredit AI Lab', done: step4 },
            { idx: '05', label: 'Prove Clean Split', done: step5 },
            { idx: '06', label: 'Certify & Disclose', done: step6 },
          ].map((s) => (
            <div key={s.idx} className={`rail-cell ${s.done ? 'done' : ''}`}>
              <div className="rail-idx">
                {s.done ? 'VERIFIED · ' : 'PENDING · '}
                {s.idx}
              </div>
              <div className="rail-name">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* What Is Hidden vs What Is Public & Why */}
      <section className="panel">
        <div className="panel-head" style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
          <div>
            <div className="kicker" style={{ marginBottom: 4 }}>
              SPECIFICATION 01 · PRIVACY BOUNDARY MATRIX
            </div>
            <h2 className="panel-title">What Is Hidden, What Is Public, and Why</h2>
            <p className="panel-desc">
              Transparent chains expose ground truth and training datasets; centralized SaaS forces
              blind trust. Midnight&apos;s dual ledger resolves both.
            </p>
          </div>
          <span className="tag tag-ink" style={{ flexShrink: 0 }}>
            10 IMPURE + 9 PURE CIRCUITS
          </span>
        </div>

        <div className="table-frame">
          <table>
            <thead>
              <tr>
                <th>Protocol Artifact</th>
                <th>State Plane</th>
                <th>Compact 0.28 Mechanism</th>
                <th>Security &amp; Business Rationale</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>Questions, Ground-Truth Answers &amp; Salts</strong>
                </td>
                <td>
                  <span className="tag tag-private">Private Witness</span>
                </td>
                <td className="mono">itemTree: HistoricMerkleTree&lt;10&gt;</td>
                <td>
                  Exposing ground truth ruins a benchmark permanently. Only hiding SHA-256
                  commitments enter the ledger.
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Per-Question Pass/Fail &amp; Model Outputs</strong>
                </td>
                <td>
                  <span className="tag tag-private">Private Witness</span>
                </td>
                <td className="mono">submitEvalBatch (4-item atomic)</td>
                <td>
                  Blocks answer-key probing while unlinkable <code className="mono">itemNullifiers</code>{' '}
                  stop cherry-picking or item replay.
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Held-Out Canaries &amp; Training Corpus Docs</strong>
                </td>
                <td>
                  <span className="tag tag-private">Private Witness</span>
                </td>
                <td className="mono">derivePathIndex10 + canaryTree&lt;6&gt;</td>
                <td>
                  Proves every canary is strictly absent from the lab&apos;s pre-committed sorted
                  corpus without exposing training data.
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Certified Pass/Fail, Exact Score (bps) &amp; Weights Hash</strong>
                </td>
                <td>
                  <span className="tag tag-public">Public Ledger</span>
                </td>
                <td className="mono">certifiedModels / certifiedScoreBps</td>
                <td>
                  Hospitals, enterprises, and buyers verify clean-split compliance and exact floor
                  scores on-chain in O(1).
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Regulatory Deep-Dive Audit Bundle</strong>
                </td>
                <td>
                  <span className="tag tag-emerald">Selective Disclosure</span>
                </td>
                <td className="mono">grantSelectiveDisclosure</td>
                <td>
                  Certified labs issue verifiable encrypted receipts exclusively to accredited
                  auditors (FDA / EU AI Act).
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Three Cryptographic Pillars (Ruled Editorial Columns) */}
      <section className="grid-3">
        <div className="panel">
          <div className="kicker" style={{ marginBottom: 8 }}>
            MECHANISM 01
          </div>
          <h3 className="panel-title">Sorted-Merkle Non-Membership</h3>
          <p className="panel-desc" style={{ marginTop: 8 }}>
            Labs commit a sorted depth-10 Poseidon root of their training corpus{' '}
            <em>before</em> canary proofs. Inside <code className="mono">proveCanaryExclusion</code>,{' '}
            <code className="mono">derivePathIndex10</code> derives leaf indices directly from Merkle{' '}
            <code className="mono">goes_left</code> bits to verify adjacent bounds across all 3
            modes (<code className="mono">BELOW_MIN</code>, <code className="mono">INTERIOR_GAP</code>,{' '}
            <code className="mono">ABOVE_MAX</code>).
          </p>
        </div>

        <div className="panel">
          <div className="kicker" style={{ marginBottom: 8 }}>
            MECHANISM 02
          </div>
          <h3 className="panel-title">Anti-Probing 4-Item ZK Batches</h3>
          <p className="panel-desc" style={{ marginTop: 8 }}>
            <code className="mono">submitEvalBatch</code> grades 4 items inside ZK and discloses only
            the aggregate count (0..4) plus 4 domain-separated nullifiers bound to{' '}
            <code className="mono">labSk</code>. <code className="mono">finalizeCertification</code>{' '}
            enforces exact integer floor division, rejecting even a ±1 basis-point lie.
          </p>
        </div>

        <div className="panel">
          <div className="kicker" style={{ marginBottom: 8 }}>
            MECHANISM 03
          </div>
          <h3 className="panel-title">Verified Zero-Leakage QA</h3>
          <p className="panel-desc" style={{ marginTop: 8 }}>
            26 automated Vitest suites verify every Compact assertion, contaminated-corpus rejection,
            non-terminating fraction rounding (<code className="mono">5/12 = 4166 bps</code>),
            bit-for-bit batch indistinguishability, and an 84-secret raw{' '}
            <code className="mono">ContractState</code> leak probe.
          </p>
        </div>
      </section>
    </div>
  );
};
