// SPDX-License-Identifier: Apache-2.0
// Midnight Lace DApp Connector & Network Configuration Adapter.

export interface MidnightServiceUriConfig {
  readonly indexerUri: string;
  readonly indexerWsUri: string;
  readonly proverServerUri: string;
  readonly substrateNodeUri?: string;
}

export interface LaceWalletApi {
  readonly state: () => Promise<{
    readonly address?: string;
    readonly coinPublicKey?: string;
    readonly encryptionPublicKey?: string;
  }>;
  readonly balanceAndProveTransaction?: (tx: unknown, newCoins?: unknown[]) => Promise<unknown>;
  readonly submitTransaction?: (tx: unknown) => Promise<string>;
}

export interface LaceWalletProvider {
  readonly name?: string;
  readonly apiVersion?: string;
  readonly enable: () => Promise<LaceWalletApi>;
  readonly isEnabled?: () => Promise<boolean>;
  readonly serviceUriConfig?: () => Promise<MidnightServiceUriConfig>;
}

export interface WalletConnectionStatus {
  readonly mode: 'LACE_CONNECTED' | 'LOCAL_MIDNIGHT_VM';
  readonly walletDetected: boolean;
  readonly walletName: string;
  readonly apiVersion: string | null;
  readonly address: string | null;
  readonly network: 'midnight-preprod' | 'local-compact-vm';
  readonly serviceConfig: MidnightServiceUriConfig;
  readonly note: string;
}

export const MIDNIGHT_PREPROD_CONFIG: MidnightServiceUriConfig = {
  indexerUri: 'https://indexer.testnet-02.midnight.network/api/v1/graphql',
  indexerWsUri: 'wss://indexer.testnet-02.midnight.network/api/v1/graphql/ws',
  proverServerUri: 'http://127.0.0.1:6300',
  substrateNodeUri: 'https://rpc.testnet-02.midnight.network',
};

interface WindowWithMidnight {
  midnight?: {
    mnLace?: LaceWalletProvider;
  };
}

export function detectLaceWallet(): LaceWalletProvider | null {
  if (typeof globalThis === 'undefined') return null;
  const win = globalThis as unknown as WindowWithMidnight;
  return win.midnight?.mnLace ?? null;
}

export async function connectMidnightWallet(): Promise<WalletConnectionStatus> {
  const provider = detectLaceWallet();
  if (!provider) {
    return {
      mode: 'LOCAL_MIDNIGHT_VM',
      walletDetected: false,
      walletName: 'Midnight Compact 0.28 Local VM',
      apiVersion: 'compact-runtime@0.21.0',
      address: null,
      network: 'local-compact-vm',
      serviceConfig: MIDNIGHT_PREPROD_CONFIG,
      note: 'Lace Midnight extension not detected — executing real compiled EvalSeal Compact circuits directly in browser via @midnight-ntwrk/compact-runtime WASM.',
    };
  }

  const api = await provider.enable();
  const state = await api.state();
  const serviceConfig = provider.serviceUriConfig
    ? await provider.serviceUriConfig()
    : MIDNIGHT_PREPROD_CONFIG;

  return {
    mode: 'LACE_CONNECTED',
    walletDetected: true,
    walletName: provider.name ?? 'Midnight Lace',
    apiVersion: provider.apiVersion ?? '1.x',
    address: state.address ?? state.coinPublicKey ?? 'Connected',
    network: 'midnight-preprod',
    serviceConfig,
    note: 'Connected to Midnight Lace DApp Connector.',
  };
}
