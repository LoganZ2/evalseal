// SPDX-License-Identifier: Apache-2.0
// Unit tests for FIPS 180-4 SHA-256, 128-bit key derivation, SortedCorpusTree, and derivePathIndex10.

import { describe, expect, it } from 'vitest';
import {
  SortedCorpusTree,
  bytesToHex,
  deriveKey128FromText,
  hexToBytes,
  pureCircuits,
  sha256String,
} from '../index.js';

describe('Crypto & SortedCorpusTree Edge Cases', () => {
  it('matches official NIST FIPS 180-4 SHA-256 test vectors', () => {
    expect(bytesToHex(sha256String(''))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
    expect(bytesToHex(sha256String('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(
      bytesToHex(sha256String('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))
    ).toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
  });

  it('round-trips hex encoding and derives deterministic 128-bit corpus keys', () => {
    const bytes = hexToBytes('0xdeadbeef01234567');
    expect(bytesToHex(bytes)).toBe('deadbeef01234567');
    const k1 = deriveKey128FromText('clinical-doc-alpha');
    const k2 = deriveKey128FromText('clinical-doc-alpha');
    const k3 = deriveKey128FromText('clinical-doc-beta');
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k1 >= 0n && k1 < 1n << 128n).toBe(true);
  });

  it('verifies derivePathIndex10 matches exact leaf positions across a 64-leaf tree (including high bits)', () => {
    const docs = Array.from({ length: 64 }, (_, i) => ({
      id: `D-${i}`,
      label: `Document ${i}`,
      key: BigInt((i + 1) * 1000),
    }));
    const tree = new SortedCorpusTree(docs);
    expect(tree.size).toBe(64);
    for (const idx of [0, 1, 2, 3, 7, 15, 16, 31, 32, 47, 62, 63]) {
      const path = tree.getPath(idx);
      expect(pureCircuits.derivePathIndex10(path)).toBe(BigInt(idx));
    }
  });

  it('rejects duplicate keys and invalid corpus sizes (< 2 or > 1024)', () => {
    expect(() => new SortedCorpusTree([{ id: 'only-one', label: 'A', key: 10n }])).toThrow(
      /between 2 and 1024/
    );
    expect(
      () =>
        new SortedCorpusTree([
          { id: 'd1', label: 'A', key: 42n },
          { id: 'd2', label: 'B', key: 42n },
        ])
    ).toThrow(/Duplicate corpus key/);
    const tooMany = Array.from({ length: 1025 }, (_, i) => ({
      id: `D-${i}`,
      label: `Doc ${i}`,
      key: BigInt(i + 1),
    }));
    expect(() => new SortedCorpusTree(tooMany)).toThrow(/between 2 and 1024/);
  });

  it('automatically sorts unsorted documents and builds valid BELOW_MIN, INTERIOR_GAP, ABOVE_MAX, and CONTAMINATED results', () => {
    const tree = new SortedCorpusTree([
      { id: 'c', label: 'C', key: 500n },
      { id: 'a', label: 'A', key: 100n },
      { id: 'b', label: 'B', key: 300n },
    ]);
    expect(tree.entries.map((e) => e.id)).toEqual(['a', 'b', 'c']);
    const dummyPath = tree.getPath(0);
    const salt = new Uint8Array(32).fill(1);

    const below = tree.buildExclusionProof(50n, salt, dummyPath);
    expect(below.contaminated).toBe(false);
    if (!below.contaminated) expect(below.modeLabel).toBe('BELOW_MIN');

    const interior = tree.buildExclusionProof(200n, salt, dummyPath);
    expect(interior.contaminated).toBe(false);
    if (!interior.contaminated) {
      expect(interior.modeLabel).toBe('INTERIOR_GAP');
      expect(interior.leftIndex).toBe(0);
      expect(interior.rightIndex).toBe(1);
    }

    const above = tree.buildExclusionProof(900n, salt, dummyPath);
    expect(above.contaminated).toBe(false);
    if (!above.contaminated) expect(above.modeLabel).toBe('ABOVE_MAX');

    const leaked = tree.buildExclusionProof(300n, salt, dummyPath);
    expect(leaked.contaminated).toBe(true);
    if (leaked.contaminated) expect(leaked.leakedEntry.id).toBe('b');
  });
});
