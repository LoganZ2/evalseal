import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';

interface Slide {
  readonly eyebrow: string;
  readonly title: string;
  readonly bullets: readonly string[];
  readonly callout?: string;
}

const SLIDES: readonly Slide[] = [
  {
    eyebrow: 'SLIDE 01 / 08 · EXECUTIVE BRIEF',
    title: 'EvalSeal: Zero-Knowledge Contamination-Free AI Benchmarks on Midnight',
    bullets: [
      '<strong>Mission:</strong> Cryptographically certify AI model benchmark scores AND clean training-data splits without revealing test answers, model weights, or proprietary datasets.',
      '<strong>Market Catalyst:</strong> Regulated industries (clinical healthcare, SR 11-7 banking, EU AI Act) demand auditable evaluation — yet public benchmarks get scraped into training sets within weeks.',
      '<strong>Native Midnight Architecture:</strong> 507-line Compact 0.28 contract (10 impure + 9 pure circuits) compiled cleanly on compactc v0.36.1 with full ZKIR &amp; Halo2 verifier/prover keys.',
    ],
    callout:
      'Apache-2.0 Open Source · 26/26 Automated Tests Passing · 84-Secret Zero-Leakage Scan Verified',
  },
  {
    eyebrow: 'SLIDE 02 / 08 · THE PROBLEM',
    title: 'Why AI Leaderboards Are Structurally Broken',
    bullets: [
      '<strong>Silent Contamination:</strong> Labs ingest leaked public benchmark questions during pretraining, posting inflated 99% scores that fail in real clinical or financial deployment.',
      '<strong>Cherry-Picking &amp; Answer Probing:</strong> Self-reported scores hide failing categories, while public per-question grading APIs let adversaries extract ground-truth keys.',
      '<strong>The Transparent-Chain Trap:</strong> Putting test answers or training corpora on Ethereum or Solana immediately destroys everyone&apos;s proprietary IP.',
    ],
    callout:
      'Regulated buyers need cryptographic certainty WITHOUT forcing benchmark owners or AI labs to expose crown-jewel datasets.',
  },
  {
    eyebrow: 'SLIDE 03 / 08 · WHY MIDNIGHT NETWORK',
    title: 'Dual-Ledger Privacy Fits EvalSeal Like a Lock and Key',
    bullets: [
      '<strong>Private Local Witness Plane:</strong> Ground-truth answers, 256-bit salts, per-item grades, held-out canaries, training documents, and secret keys remain 100% off-chain.',
      '<strong>Public Verifiable Ledger Plane:</strong> Hiding Merkle trees (itemTree, canaryTree), pre-committed training corpus roots, unlinkable nullifiers, and exact certified scores.',
      '<strong>Selective Regulatory Disclosure:</strong> Certified labs issue verifiable encrypted audit receipts exclusively to accredited regulators (FDA / EU AI Act) via grantSelectiveDisclosure.',
    ],
  },
  {
    eyebrow: 'SLIDE 04 / 08 · CRYPTOGRAPHIC INNOVATION I',
    title: 'Sorted-Merkle Non-Membership Against Data Contamination',
    bullets: [
      '<strong>Pre-Evaluation Binding:</strong> Before seeing held-out canaries, labs commit the depth-10 Poseidon Merkle root of their sorted 128-bit training corpus keys (up to 1,024 shards).',
      '<strong>In-Circuit Index Derivation:</strong> derivePathIndex10 computes leaf positions directly from Merkle goes_left bits — blocking forged or non-adjacent boundary indices.',
      '<strong>Complete Coverage (3 Modes):</strong> Mode 0 proves interior gap (leftIdx + 1 == rightIdx ∧ leftKey < canaryKey < rightKey); Mode 1 proves below-min; Mode 2 proves above-max.',
      '<strong>Unforgeable Catch:</strong> If even ONE canary leaked into training data, no valid adjacent witness exists and proveCanaryExclusion cryptographically aborts.',
    ],
  },
  {
    eyebrow: 'SLIDE 05 / 08 · CRYPTOGRAPHIC INNOVATION II',
    title: 'Anti-Probing 4-Item ZK Batches & Exact Floor-Division Scoring',
    bullets: [
      '<strong>Atomic 4-Item Grading:</strong> submitEvalBatch scores 4 benchmark items inside ZK and discloses ONLY the aggregate pass count (0..4) — hiding which individual question failed.',
      '<strong>Unlinkable Domain Nullifiers:</strong> Every item and canary emits a nullifier bound to labSk + modelRunId — preventing cherry-picking and replay while keeping cross-lab runs unlinkable.',
      '<strong>Zero-Tolerance Score Math:</strong> finalizeCertification enforces claimedScoreBps * requiredItems <= passed * 10000 < (claimedScoreBps + 1) * requiredItems — blocking ±1 bps tampering.',
    ],
  },
  {
    eyebrow: 'SLIDE 06 / 08 · ENGINEERING & QA RIGOR',
    title: 'Real Toolchain Compilation & 26 Adversarial Security Tests',
    bullets: [
      '<strong>Native Compilation:</strong> evalseal.compact compiles cleanly on compactc v0.36.1 (Compact 0.28 / compact-runtime@0.21.0) producing real ZKIR and all 10 verifier/prover keys.',
      '<strong>26 Automated Vitest Suites:</strong> Tests every contract assert, contaminated-corpus attacks, non-terminating fraction precision (5/12 = 4166 bps), item replay, cross-lab hijack, and post-freeze rules.',
      '<strong>Empirical Privacy Proofs:</strong> Automated 84-secret scan over serialized ContractState confirms 0 bits leaked; bit-for-bit indistinguishability test proves observers cannot tell which item failed.',
    ],
  },
  {
    eyebrow: 'SLIDE 07 / 08 · BUSINESS VIABILITY',
    title: 'Commercial Model for Regulated AI Assurance',
    bullets: [
      '<strong>Design Partners &amp; Buyers:</strong> Clinical AI hospital networks, financial model-risk committees (SR 11-7), defense procurement, and benchmark consortia (MedQA, ARC, SWE-bench).',
      '<strong>Revenue Streams:</strong> Per-certification protocol fees ($500–$5,000 per model run), enterprise verifier API seats, and regulatory selective-disclosure compliance feeds.',
      '<strong>Defensible Moat:</strong> Midnight privacy lets benchmark owners monetize private test suites repeatedly without ever burning their ground-truth answer keys.',
    ],
  },
  {
    eyebrow: 'SLIDE 08 / 08 · ROADMAP & DELIVERABLES',
    title: 'From Midnight Wave 3 to Mainnet Enterprise Audits',
    bullets: [
      '<strong>Wave 3 (Delivered):</strong> Full Compact 0.28 contract, Sorted-Merkle prover, TypeScript SDK, 26 passing tests, Lace DApp Connector adapter, and live in-browser Midnight Compact VM.',
      '<strong>Phase 2 (Preprod Testnet):</strong> Deploy to Midnight testnet with remote proving server, scale corpus tree depth to 20 (1M+ shards), and release Python CLI for HuggingFace/vLLM pipelines.',
      '<strong>Phase 3 (Mainnet):</strong> Multi-benchmark registry, bonded benchmark availability guarantees, and native FDA / EU AI Act selective-disclosure export tooling.',
    ],
    callout: 'github.com/LoganZ2/evalseal · Apache License 2.0 · Midnight Buildathon Wave 3',
  },
];

export const PitchDeckTab: React.FC = () => {
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <div className="kicker">CHAPTER 05 · PRESENTATION DOSSIER</div>
          <h1 className="page-title">EvalSeal Wave 3 Pitch Deck</h1>
          <p className="page-desc">
            Navigate all 8 slides below or launch the fullscreen standalone deck for projection.
          </p>
        </div>
        <div className="row">
          <a
            href="./slides.html"
            target="_blank"
            rel="noreferrer"
            className="btn btn-ghost btn-sm"
            style={{ textDecoration: 'none' }}
          >
            <ExternalLink size={13} /> Standalone Deck
          </a>
          <button
            className="btn btn-sm"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
          >
            <ChevronLeft size={14} /> Prev
          </button>
          <button
            className="btn btn-ink btn-sm"
            disabled={index === SLIDES.length - 1}
            onClick={() => setIndex((i) => Math.min(SLIDES.length - 1, i + 1))}
          >
            Next <ChevronRight size={14} />
          </button>
        </div>
      </header>

      <article className="slide-frame">
        <div>
          <div className="kicker">{slide.eyebrow}</div>
          <h2 className="slide-title">{slide.title}</h2>
          <ul className="slide-list">
            {slide.bullets.map((b, i) => (
              <li key={i} dangerouslySetInnerHTML={{ __html: b }} />
            ))}
          </ul>
        </div>

        <div className="stack-sm">
          {slide.callout && <div className="slide-callout">{slide.callout}</div>}
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div className="row" style={{ gap: 6 }}>
              {SLIDES.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setIndex(i)}
                  aria-label={`Slide ${i + 1}`}
                  style={{
                    width: i === index ? 28 : 10,
                    height: 6,
                    border: 'none',
                    background: i === index ? '#141413' : '#dcd8cc',
                    transition: 'width 0.14s ease',
                  }}
                />
              ))}
            </div>
            <span className="mono" style={{ fontSize: '0.72rem', color: '#848178' }}>
              EVALSEAL · MIDNIGHT COMPACT 0.28 · APACHE-2.0
            </span>
          </div>
        </div>
      </article>
    </div>
  );
};
