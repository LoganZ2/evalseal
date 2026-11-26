# EvalSeal — Zero-Knowledge Contamination-Free AI Benchmark Protocol on Midnight

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-141413.svg)](LICENSE)
[![Midnight Compact](https://img.shields.io/badge/Midnight_Compact-0.28_%2F_compactc_0.36.1-0b6e4f.svg)](contract/src/evalseal.compact)
[![Tests](https://img.shields.io/badge/Vitest-26%2F26_Passing-0b6e4f.svg)](contract/src/test)
[![Privacy Audit](https://img.shields.io/badge/Leak_Probe-0%2F84_Secrets_Leaked-1d4ed8.svg)](contract/src/test/privacy-attacks.test.ts)

**EvalSeal** is a Midnight Network zero-knowledge protocol that lets AI labs cryptographically prove both **benchmark scores** and **contamination-free training splits** — without revealing ground-truth answers, model weights, per-question outputs, or proprietary training corpora.

- **Live Interactive App (Real Compiled Compact WASM VM):** https://loganz2.github.io/evalseal/
- **Demo Video (YouTube · 2m22s HD walkthrough):** https://youtu.be/giASa_QmpLc · [`docs/evalseal-demo.mp4`](docs/evalseal-demo.mp4)
- **Standalone Pitch Deck (HTML / Print PDF):** https://loganz2.github.io/evalseal/slides.html · [`docs/EvalSeal-Deck.pdf`](docs/EvalSeal-Deck.pdf)
- **Compact Smart Contract:** [`contract/src/evalseal.compact`](contract/src/evalseal.compact) (507 lines · 10 impure circuits + 9 pure circuits · compiled with `compactc v0.36.1`)

---

## Why EvalSeal Exists (and Why It Requires Midnight)

Public AI leaderboards suffer from three structural failures:

1. **Silent Data Contamination:** Pretraining pipelines ingest leaked public benchmarks, allowing models to post inflated 99% scores that collapse in regulated production (clinical healthcare, SR 11-7 finance, EU AI Act).
2. **Cherry-Picking & Answer Probing:** Self-reported evaluations hide weak subsets, while per-question grading APIs leak ground-truth keys via repeated querying.
3. **The Transparent-Chain Trap:** Transparent smart-contract chains (Ethereum/Solana) make ground-truth answers and training manifests public on-chain, instantly destroying everyone's proprietary IP. Centralized evaluation SaaS forces blind trust.

**Midnight Network's dual-ledger architecture solves both problems natively:** private witnesses stay strictly on the prover's device while Compact circuits publish unforgeable cryptographic commitments, unlinkable nullifiers, and verified aggregate scores on-chain.

---

## Dual-Ledger Privacy Model: What Is Hidden vs. What Is Public & Why

| Protocol Artifact | Visibility | Midnight Compact Mechanism | Why This Boundary Matters |
| :--- | :--- | :--- | :--- |
| **Benchmark Questions, Ground-Truth Answers & 256-bit Salts** | **Private Witness** (Off-chain) | `itemTree: HistoricMerkleTree<10, Bytes<32>>` + `getEvalItemWitness()` | Exposing ground truth ruins a benchmark permanently. Only salted SHA-256 commitments enter the ledger. |
| **Model Outputs & Per-Question Pass/Fail** | **Private Witness** (Off-chain) | 4-item batched `submitEvalBatch` + unlinkable `itemNullifiers` | Blocks answer-key probing while domain-separated nullifiers prevent cherry-picking and item replay. |
| **Held-Out Canaries & Training Corpus Shards** | **Private Witness** (Off-chain) | Sorted-Merkle Non-Membership (`derivePathIndex10` + `canaryTree<6>`) | Proves every canary is absent from the lab's pre-committed training set without revealing datasets or canary preimages. |
| **Owner & Lab Secret Keys (`ownerSk`, `labSk`)** | **Private Witness** (Off-chain) | `localSecretKey()` + `ownerCommitment` / `registeredLabs` | Authenticates benchmark governance and lab ownership in ZK without exposing signing secrets. |
| **Certified Pass/Fail, Exact Score (bps) & Weights Hash** | **Public Ledger** (On-chain) | `certifiedModels`, `certifiedScoreBps`, `modelWeightsCommitments` | Hospitals, enterprises, and buyers verify clean-split compliance and exact floor-division scores in O(1). |
| **Regulatory Deep-Dive Audit Bundle** | **Selective Disclosure** | `grantSelectiveDisclosure` + `disclosureCommitments` | Certified labs issue verifiable encrypted receipts exclusively to accredited auditors (FDA / EU AI Act), even after benchmark freeze. |

---

## Protocol Architecture

```mermaid
flowchart LR
  subgraph Private["Private Local Prover Plane (0 Bytes On-Chain)"]
    direction TB
    O["Benchmark Owner<br/>ownerSk · Q&A Vault · Canaries"]
    L["Accredited AI Lab<br/>labSk · Sorted Training Corpus · Model Answers"]
    W["Compact Witnesses<br/>getEvalItemWitness · getCanaryExclusionWitness · getDisclosureWitness"]
    O --> W
    L --> W
  end

  subgraph Circuits["Midnight Compact 0.28 ZK Circuits (compactc 0.36.1)"]
    direction TB
    C1["proveCanaryExclusion<br/>derivePathIndex10 + 3-mode Sorted Merkle Non-Membership"]
    C2["submitEvalBatch<br/>4-item Atomic Private Grading + Unlinkable Nullifiers"]
    C3["finalizeCertification<br/>Exact Floor-Division Score + Clean-Split Gate"]
    C4["grantSelectiveDisclosure<br/>Encrypted Auditor Receipt Commitment"]
  end

  subgraph Public["Public Midnight Ledger (Verifiable by Anyone)"]
    direction TB
    P1["itemTree&lt;10&gt; &amp; canaryTree&lt;6&gt; Roots"]
    P2["trainingManifestRoots &amp; modelWeightsCommitments"]
    P3["itemNullifiers &amp; canaryNullifiers"]
    P4["certifiedModels · certifiedScoreBps · disclosureCommitments"]
  end

  W --> C1 & C2 & C3 & C4
  C1 --> P1 & P2 & P3
  C2 --> P3
  C3 --> P4
  C4 --> P4
```

### Core Cryptographic Mechanism 1: Sorted-Merkle Non-Membership (`proveCanaryExclusion`)

Before evaluating, an AI lab commits the Poseidon Merkle root of its sorted 128-bit training corpus keys (`SortedCorpusTree`, depth 10, 2–1,024 shards) via `registerModelRun`. To prove a held-out canary `C` is **not** in the training set:

1. The prover proves `C` belongs to the benchmark's hidden `canaryTree<6>` and emits an unlinkable `canaryNullifier` bound to `(benchmarkId, modelRunId, canaryCommitment, labSk)`.
2. Inside the circuit, `derivePathIndex10` derives exact leaf indices `leftIdx` and `rightIdx` directly from the Merkle paths' `goes_left` bits — preventing forged or non-adjacent boundary indices.
3. Both boundary leaves (`computeCorpusLeaf(key, idx)`) are checked against the pre-committed `trainingManifestRoots[modelRunId]`.
4. The circuit enforces one of three exhaustive non-membership modes:
   - **Mode 0 (`INTERIOR_GAP`):** `leftIdx + 1 == rightIdx ∧ leftKey < canaryKey < rightKey`
   - **Mode 1 (`BELOW_MIN`):** `leftIdx == 0 ∧ canaryKey < leftKey`
   - **Mode 2 (`ABOVE_MAX`):** `rightIdx + 1 == corpusSize ∧ rightKey < canaryKey`

If even **one** canary leaked into the training corpus, no valid adjacent boundary witness exists and the circuit cryptographically aborts — making certification mathematically impossible.

### Core Cryptographic Mechanism 2: Batched Anti-Probing Evaluation (`submitEvalBatch` + `finalizeCertification`)

- Each call to `submitEvalBatch` evaluates **4 distinct benchmark items** inside ZK, verifies each item's Merkle membership in `itemTree<10>`, inserts 4 unlinkable `itemNullifiers` (preventing cherry-picking or replay), and discloses **only** the aggregate batch pass count (`0..4`).
- `finalizeCertification` checks `cleanSplitVerified == canaryCount`, `scoredItems == requiredItems`, and enforces exact integer floor division:
  `claimedScoreBps * requiredItems <= passedItems * 10000 < (claimedScoreBps + 1) * requiredItems`
  rejecting even a ±1 basis-point score manipulation.

---

## Compact 0.28 Circuit Reference

| Circuit | Role | Summary |
| :--- | :--- | :--- |
| `constructor` | Owner | Seals `benchmarkId`, `benchmarkName`, `ownerCommitment`, `passThresholdBps`, `requiredBatches`, `canaryCount` (`phase = SETUP`). |
| `commitEvalItem` | Owner | Inserts a unique salted Q&A commitment into `itemTree<10>` during `SETUP`. |
| `commitCanary` | Owner | Inserts a unique salted canary commitment into `canaryTree<6>` during `SETUP`. |
| `activateBenchmark` | Owner | Transitions `SETUP -> ACTIVE` once item & canary quotas are completely sealed. |
| `registerLab` | Owner | Accredits an AI lab commitment (`deriveLabCommitment(id, labSk)`). |
| `freezeBenchmark` | Owner | Permanently freezes new evaluations (`ACTIVE -> FROZEN`) while preserving post-freeze selective disclosure. |
| `registerModelRun` | Accredited Lab | Commits `modelWeightsHash`, sorted `trainingCorpusRoot` (`Field`), and `trainingCorpusSize` (`2..1024`). |
| `proveCanaryExclusion` | Accredited Lab | Verifies hidden canary membership + 3-mode sorted-Merkle non-membership against `trainingCorpusRoot`. |
| `submitEvalBatch` | Accredited Lab | Atomically grades 4 private benchmark items in ZK; discloses only aggregate pass count + 4 unlinkable nullifiers. |
| `finalizeCertification` | Accredited Lab | Enforces clean-split completion, full item coverage, and exact floor-division `certifiedScoreBps`. |
| `grantSelectiveDisclosure` | Certified Lab | Publishes a salted auditor disclosure commitment (`auditorPubKey`, `encryptedBundleHash`, `disclosureSalt`). |

Plus 9 exported pure circuits (`deriveOwnerCommitment`, `deriveLabCommitment`, `computeEvalItemCommitment`, `computeCanaryCommitment`, `computeCorpusLeaf`, `computeItemNullifier`, `computeCanaryNullifier`, `computeDisclosureCommitment`, `derivePathIndex10`).

---

## Quickstart & How Judges Can Test

### 1. Instant Browser Demo (Zero Setup)
Open the live web app at **https://loganz2.github.io/evalseal/** (runs the actual compiled Compact contract via `@midnight-ntwrk/compact-runtime@0.21.0` WebAssembly, with automatic Midnight Lace DApp Connector detection):
- Click **Run Clean-Split Demo** to deploy `MedGuard Clinical Safety Benchmark v1.0`, commit 8 private items + 3 canaries across all 3 boundary modes, certify `HelixMed-Clean-7B` at `87.50% PASS`, issue an FDA selective disclosure, and inspect the **0 / 84 secrets leaked** audit.
- Click **Catch Contamination Attack** to watch `ShortcutMed-Leaked-7B` (which memorized Canary `CAN-02`) get **cryptographically rejected** inside `proveCanaryExclusion`.
- Switch to **03 Lab Prover** and click **Cheat +1 bps** to watch `finalizeCertification` reject a 1-basis-point lie.

### 2. Run Locally & Verify All 26 Tests

```bash
git clone https://github.com/LoganZ2/evalseal.git
cd evalseal
npm install

# Run all 26 functional, boundary, precision, and adversarial zero-leakage tests
npm test

# Typecheck and build both @evalseal/contract and @evalseal/web
npm run typecheck
npm run build

# Start interactive local web app
npm --workspace web run dev
```

### 3. Recompile Compact Contract & Regenerate Prover/Verifier Keys (Optional)

Compiled JS/TS artifacts, ZKIR (`zkir/`), compiler metadata (`compiler/`), and verifier keys (`keys/*.verifier`) are committed in `contract/src/managed/evalseal/`. Large binary Halo2 `.prover` keys (~238 MB total) are gitignored and can be regenerated with `compactc v0.36.1` (Compact 0.28):

```bash
npm run compact       # Full ZKIR + prover/verifier key generation
npm run compact:fast  # Fast contract compilation (--skip-zk)
```

---

## Security & Test Verification Summary

`npm test` runs **4 Vitest suites (26 tests, ~2.6s)** against the real compiled Midnight contract:

| Suite | Coverage | Result |
| :--- | :--- | :--- |
| [`evalseal.test.ts`](contract/src/test/evalseal.test.ts) | Constructor bounds, owner/lab RBAC, quotas, full PASS & FAIL lifecycles, all 3 exclusion modes, contaminated-corpus rejection (3 attack variants), replay/cherry-picking blocking, tampered ground-truth rejection, ±1 bps fraud rejection, cross-lab hijacking, freeze immutability | **15 / 15 passed** |
| [`privacy-attacks.test.ts`](contract/src/test/privacy-attacks.test.ts) | **84-secret adversary leak scan** across serialized public ledger + raw WASM `ContractState`, cross-lab nullifier unlinkability, and **bit-for-bit indistinguishability** proving observers cannot tell which item failed inside a 4-item batch | **3 / 3 passed** |
| [`merkle-crypto.test.ts`](contract/src/test/merkle-crypto.test.ts) | Official NIST FIPS 180-4 SHA-256 test vectors, 128-bit key derivation, `derivePathIndex10` bit accuracy across 64 leaves, duplicate-key & size-bound checks | **5 / 5 passed** |
| [`precision-and-providers.test.ts`](contract/src/test/precision-and-providers.test.ts) | Non-terminating fraction floor-division precision (`5/12 = 4166 bps`, rejecting `4167` & `4165`), verification of all 10 compiled circuit verifier keys, and Lace DApp Connector fallback | **3 / 3 passed** |

---

## Repository Structure

```text
evalseal/
├── contract/
│   ├── src/
│   │   ├── evalseal.compact          # Midnight Compact 0.28 contract (10 impure + 9 pure circuits)
│   │   ├── merkle.ts                 # SortedCorpusTree (depth-10 Poseidon Merkle non-membership prover)
│   │   ├── witnesses.ts              # EvalSealPrivateState & Compact witness implementations
│   │   ├── simulator.ts              # Multi-actor Midnight Compact VM simulator + leak auditor
│   │   ├── providers.ts              # Midnight Lace DApp Connector adapter & testnet config
│   │   ├── crypto.ts                 # Isomorphic FIPS 180-4 SHA-256 & key derivation utilities
│   │   ├── demo-data.ts              # MedGuard Clinical Safety v1.0 demo fixture (3 model scenarios)
│   │   ├── managed/evalseal/         # Compiled Compact JS/TS, ZKIR-v3, verifier keys
│   │   └── test/                     # 4 Vitest suites (26 functional + adversarial privacy tests)
├── web/                              # Interactive React + Vite + WASM Dual-Ledger Dossier App
│   ├── public/slides.html            # Standalone 8-slide Pitch Deck
│   └── src/                          # Swiss archival dual-ledger UI wired to real Compact VM
├── docs/
│   ├── EvalSeal-Deck.pdf             # Exported 8-slide presentation PDF
│   └── evalseal-demo.mp4             # ~2-minute live walkthrough video
├── LICENSE                           # Apache License 2.0
└── README.md
```

---

## License

Licensed under the **Apache License, Version 2.0**. See [`LICENSE`](LICENSE) for the full text.
