// SPDX-License-Identifier: Apache-2.0
// Public entry point for @evalseal/contract.

export {
  BenchmarkPhase,
  Contract,
  ledger,
  pureCircuits,
  expectedVk,
  circuitSignatures,
  type CanaryExclusionWitness,
  type DisclosureWitness,
  type EvalItemWitness,
  type Ledger,
  type Witnesses,
} from './managed/evalseal/contract/index.js';

export {
  bytesEqual,
  bytesToHex,
  canonicalAnswerHash,
  canonicalQuestionHash,
  deriveKey128FromText,
  deterministicBytes32,
  hexToBytes,
  randomBytes32,
  sha256,
  sha256String,
  shortHex,
} from './crypto.js';

export {
  CORPUS_TREE_DEPTH,
  MAX_CORPUS_SIZE,
  SortedCorpusTree,
  type CorpusDocumentInput,
  type CorpusTreeEntry,
  type ExclusionMode,
  type ExclusionProofResult,
} from './merkle.js';

export {
  createPrivateState,
  witnesses,
  type EvalSealPrivateState,
} from './witnesses.js';

export {
  EvalSealSimulator,
  type BenchmarkInitParams,
  type CircuitTxLog,
  type PrivacyLeakCheckResult,
  type PublicLedgerSnapshot,
  type PublicModelRunSnapshot,
} from './simulator.js';

export {
  MIDNIGHT_PREPROD_CONFIG,
  connectMidnightWallet,
  detectLaceWallet,
  type LaceWalletApi,
  type LaceWalletProvider,
  type MidnightServiceUriConfig,
  type WalletConnectionStatus,
} from './providers.js';

export {
  createMedGuardDemoFixture,
  type DemoModelScenario,
  type MedGuardDemoFixture,
  type PrivateBenchmarkItem,
  type PrivateCanarySpec,
} from './demo-data.js';
