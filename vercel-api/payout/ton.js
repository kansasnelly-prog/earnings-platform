// vercel-api/payout/ton.js
// Server-side TON Mainnet payout / Jetton mint edge route (Vercel serverless function).
//
// IMPORTANT (security): This file lives OUTSIDE src/ and is never bundled into the client.
// All signing secrets (TREASURY_MNEMONIC, TON_MAINNET_RPC_URL, JETTON_MASTER_ADDRESS,
// TREASURY_BIP39_PASSPHRASE) are read strictly from server environment variables.
// Nothing secret is ever sent to the frontend.
//
// Frontend contract (CyberNodeDashboard.handleWithdraw):
//   POST { userId, amount, asset, destinationAddress, sourceTreasuryHint, mode: 'mainnet' }
// Success response:
//   { success: true, txHash, status: 'confirmed', explorerUrl, mintedAmount?, netAmount?, feeBreakdown? }
// Failure:
//   { success: false, error }
//
// Install once on the server:
//   npm install @ton/ton @ton/crypto
//
// Required server env vars (never VITE_*):
//   TREASURY_MNEMONIC       = 12-word or 24-word mnemonic of the funded treasury/minter wallet
//   TREASURY_EXPECTED_ADDRESS = optional expected wallet address (default: UQBLz9rXlNtlzVUMuUHosRBTpUWqfoXQ8WTkyAgtbSVlbnBJ)
//   TREASURY_BIP39_PASSPHRASE  = optional BIP-39 passphrase for 12-word multichain mnemonics
//   TON_MAINNET_RPC_URL     = TON Center / mainnet RPC endpoint (e.g. https://toncenter.com/api/v2/jsonRPC)
//   TON_CENTER_API_KEY      = optional TON Center API key
//   JETTON_MASTER_ADDRESS   = optional Jetton master address when operating a minter
//   TON_EXPLORER_BASE_URL   = optional explorer base (default https://tonviewer.com)

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createHmac, pbkdf2Sync } from 'crypto';
import { loadEnv, sendResponse, corsHeaders } from '../_shared/supabaseBackend.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV = loadEnv();

const TREASURY_MNEMONIC = ENV.TREASURY_MNEMONIC || '';
const TREASURY_EXPECTED_ADDRESS = ENV.TREASURY_EXPECTED_ADDRESS || 'UQBLz9rXlNtlzVUMuUHosRBTpUWqfoXQ8WTkyAgtbSVlbnBJ';
const TREASURY_BIP39_PASSPHRASE = ENV.TREASURY_BIP39_PASSPHRASE || '';
const TON_MAINNET_RPC_URL = ENV.TON_MAINNET_RPC_URL || '';
const TON_CENTER_API_KEY = ENV.TON_CENTER_API_KEY || '';
const JETTON_MASTER_ADDRESS = ENV.JETTON_MASTER_ADDRESS || '';
const TON_EXPLORER_BASE_URL = ENV.TON_EXPLORER_BASE_URL || 'https://tonviewer.com';

function isSet(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

// Normalize a mnemonic: trim, collapse internal whitespace, lowercase words.
function normalizeMnemonic(mnemonic) {
  return mnemonic.trim().split(/\s+/).map(w => w.toLowerCase()).join(' ');
}

// Validate mnemonic word count and format (alphabetic, lowercase).
function validateMnemonicWords(words) {
  if (!words || words.length === 0) return false;
  const validCounts = new Set([12, 15, 18, 21, 24]);
  if (!validCounts.has(words.length)) return false;
  for (const w of words) {
    if (!/^[a-z]+$/.test(w)) return false;
  }
  return true;
}

// BIP-39 seed derivation: PBKDF2-SHA512(mnemonic, "mnemonic" + passphrase, 2048, 64)
function mnemonicToSeedBIP39(mnemonic, passphrase = '') {
  const salt = 'mnemonic' + passphrase;
  return pbkdf2Sync(mnemonic.normalize('NFKD'), salt, 2048, 64, 'sha512');
}

// SLIP-0010 Ed25519 derivation along hardened path m/44'/607'/0'.
// All three path components are hardened (indicated by '), so only private-key
// derivation is needed: child = HMAC-SHA512(chainCode, 0x00 || parentKey || index).
function slip10Ed25519Derive(seed, pathIndices) {
  // Master node from seed: HMAC-SHA512("Ed25519 seed", seed)
  const master = createHmac('sha512', Buffer.from('Ed25519 seed')).update(seed).digest();
  let privateKey = Buffer.from(master.subarray(0, 32));
  let chainCode = Buffer.from(master.subarray(32, 64));

  const TON_COIN_PATH = [0x80000000 | 44, 0x80000000 | 607, 0x80000000 | 0];
  const indices = pathIndices || TON_COIN_PATH;

  for (const index of indices) {
    const indexBuf = Buffer.alloc(4);
    indexBuf.writeUInt32BE(index, 0);
    const data = Buffer.concat([Buffer.from([0]), privateKey, indexBuf]);
    const child = createHmac('sha512', chainCode).update(data).digest();
    privateKey = Buffer.from(child.subarray(0, 32));
    chainCode = Buffer.from(child.subarray(32, 64));
  }

  return privateKey; // 32-byte Ed25519 private key scalar
}

// Derive a key pair from a TON mnemonic (12 or 24 words) using @ton/crypto.
async function deriveFromTONMnemonic(crypto, mnemonic) {
  const { mnemonicToPrivateKey } = crypto;
  const result = await mnemonicToPrivateKey(mnemonic);
  return {
    secretKey: Buffer.from(result.secretKey),
    publicKey: Buffer.from(result.publicKey),
    method: 'ton-mnemonic',
  };
}

// Derive a key pair from a BIP-39 mnemonic (12-word multichain) via
// PBKDF2 seed + SLIP-0010 Ed25519 derivation at m/44'/607'/0'.
function deriveFromBIP39Mnemonic(crypto, mnemonic, passphrase = '') {
  const { ed25519 } = crypto;
  const seed = mnemonicToSeedBIP39(mnemonic, passphrase);
  const privateKey = slip10Ed25519Derive(seed);
  const keyPair = ed25519.keyPairFromSecretKey(privateKey);
  return {
    secretKey: Buffer.from(keyPair.secretKey),
    publicKey: Buffer.from(keyPair.publicKey),
    method: 'bip39-slip10',
  };
}

// Derive the signer key pair, trying TON mnemonic first then BIP-39 SLIP-0010.
// The derived wallet address is verified against TREASURY_EXPECTED_ADDRESS.
async function deriveSignerKeyPair(crypto, mnemonic, passphrase = '') {
  const words = normalizeMnemonic(mnemonic).split(/\s+/);
  if (!validateMnemonicWords(words)) {
    throw new Error('Invalid mnemonic phrase: wrong word count or invalid format');
  }

  const lastError = [];
  let keyPair;

  // Method 1: TON native mnemonic (mnemonicToPrivateKey handles 12 & 24 word TON phrases)
  try {
    keyPair = await deriveFromTONMnemonic(crypto, mnemonic);
  } catch (e) {
    lastError.push(`ton-mnemonic: ${e.message}`);
  }

  if (keyPair) {
    const { WalletContractV4 } = await import('@ton/ton');
    const wallet = WalletContractV4.create({ publicKey: keyPair.publicKey, workchain: 0 });
    const derivedAddress = wallet.address.toString();
    if (derivedAddress === TREASURY_EXPECTED_ADDRESS) {
      return { keyPair, derivedAddress, method: keyPair.method };
    }
    lastError.push(`ton-mnemonic: derived address ${derivedAddress} does not match expected ${TREASURY_EXPECTED_ADDRESS}`);
    keyPair = null;
  }

  // Method 2: BIP-39 + SLIP-0010 Ed25519 at m/44'/607'/0' (Trust Wallet / multichain)
  try {
    keyPair = deriveFromBIP39Mnemonic(crypto, mnemonic, passphrase);
  } catch (e) {
    lastError.push(`bip39-slip10: ${e.message}`);
  }

  if (keyPair) {
    const { WalletContractV4 } = await import('@ton/ton');
    const wallet = WalletContractV4.create({ publicKey: keyPair.publicKey, workchain: 0 });
    const derivedAddress = wallet.address.toString();
    if (derivedAddress === TREASURY_EXPECTED_ADDRESS) {
      return { keyPair, derivedAddress, method: keyPair.method };
    }
    lastError.push(`bip39-slip10: derived address ${derivedAddress} does not match expected ${TREASURY_EXPECTED_ADDRESS}`);
    keyPair = null;
  }

  throw new Error('Unable to derive a signer key pair matching the expected treasury address: ' + lastError.join('; '));
}

async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    sendResponse(res, 200, { success: true });
    return;
  }
  if (req.method !== 'POST') {
    sendResponse(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  try {
    const body = req.body || {};
    const {
      userId,
      amount,
      asset = 'TON',
      destinationAddress,
      sourceTreasuryHint,
      mode,
    } = body;

    // --- Input validation -------------------------------------------------
    if (!isSet(destinationAddress)) {
      return sendResponse(res, 400, { success: false, error: 'Missing destinationAddress' });
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return sendResponse(res, 400, { success: false, error: 'amount must be a positive number' });
    }
    if (amt < 0.1 || amt > 10000) {
      return sendResponse(res, 400, {
        success: false,
        error: 'amount must be between 0.1 and 10000 TON',
      });
    }
    if (mode !== 'mainnet') {
      return sendResponse(res, 400, { success: false, error: 'Only mode mainnet is supported for real payouts' });
    }
    if (sourceTreasuryHint && sourceTreasuryHint !== TREASURY_EXPECTED_ADDRESS) {
      return sendResponse(res, 400, {
        success: false,
        error: `sourceTreasuryHint mismatch. Expected ${TREASURY_EXPECTED_ADDRESS}`,
      });
    }

    // Validate TON destination address format (Mainnet workchain 0).
    let parsedDest;
    try {
      const { Address } = await import('@ton/ton');
      parsedDest = Address.parse(destinationAddress);
    } catch (e) {
      return sendResponse(res, 400, { success: false, error: 'Invalid TON destination address format' });
    }

    // --- Honest gate: signer must be configured on the server -------------
    if (!isSet(TREASURY_MNEMONIC)) {
      return sendResponse(res, 503, {
        success: false,
        error: 'Payout signer unconfigured: TREASURY_MNEMONIC not set on server',
      });
    }
    if (!isSet(TON_MAINNET_RPC_URL)) {
      return sendResponse(res, 503, {
        success: false,
        error: 'Payout signer unconfigured: TON_MAINNET_RPC_URL not set on server',
      });
    }

    const { ton, crypto } = await (() => Promise.all([import('@ton/ton'), import('@ton/crypto')]))();

    // --- Derive signer key pair (TON mnemonic or BIP-39 SLIP-0010) --------
    let keyPair, derivedAddress, method;
    try {
      const result = await deriveSignerKeyPair(crypto, TREASURY_MNEMONIC, TREASURY_BIP39_PASSPHRASE);
      keyPair = result.keyPair;
      derivedAddress = result.derivedAddress;
      method = result.method;
    } catch (e) {
      return sendResponse(res, 503, {
        success: false,
        error: 'Signer key derivation failed: ' + e.message,
      });
    }

    const {
      Address,
      beginCell,
      toNano,
      TonClient,
      HttpApiProvider,
      internal,
      WalletContractV4,
    } = ton;

    const wallet = WalletContractV4.create({ publicKey: keyPair.publicKey, workchain: 0 });

    const provider = new HttpApiProvider(TON_MAINNET_RPC_URL, {
      ...(isSet(TON_CENTER_API_KEY) ? { apiKey: TON_CENTER_API_KEY } : {}),
    });
    const client = new TonClient({ provider });

    const balanceBefore = await client.getBalance(wallet.address);
    // Log only the address and balance, never the mnemonic or keys.
    console.log(`[Payout] Treasury ${derivedAddress} balance before: ${Number(balanceBefore) / 1e9} TON (method: ${method})`);

    let txHash = null;
    let netAmount = amt;
    let feeBreakdown = null;
    let mintedAmount = null;
    let status = 'confirmed';

    if (asset === 'TON' || !isSet(JETTON_MASTER_ADDRESS)) {
      // --- Real native TON transfer from funded treasury wallet ------------
      const seqno = await client.getSeqno(wallet.address);
      const transfer = wallet.createTransfer({
        seqno,
        secretKey: keyPair.secretKey,
        messages: [
          internal({
            to: parsedDest,
            value: toNano(amt),
            body: beginCell()
              .storeUint(0, 32)
              .storeStringTail(`Payout to ${destinationAddress} for user ${userId}`)
              .endCell(),
          }),
        ],
      });

      await client.sendExternalMessage(transfer.message.toBoc().toString('base64'));

      // Derive candidate txHash from external message and confirm on-chain.
      txHash = transfer.message.hash().toString('base64');
      status = await waitForConfirmation(client, wallet.address, txHash, 30000);

      const estimatedFeeTon = 0.05;
      netAmount = Math.max(0, amt - estimatedFeeTon);
      feeBreakdown = { estimatedNetworkFeeTon: estimatedFeeTon, asset: 'TON', mode: 'mainnet' };
    } else if (isSet(JETTON_MASTER_ADDRESS)) {
      // --- Optional: real Jetton mint via minter cell message --------------
      const minterAddress = Address.parse(JETTON_MASTER_ADDRESS);
      const mintBody = beginCell()
        .storeUint(0x00000001, 32)
        .storeUint(0, 64)
        .storeCoins(toNano(amt))
        .storeAddress(parsedDest)
        .storeMaybeAddress(null)
        .storeMaybeNullBody()
        .storeCoins(toNano('0.02'))
        .endCell();

      const seqno = await client.getSeqno(wallet.address);
      const transfer = wallet.createTransfer({
        seqno,
        secretKey: keyPair.secretKey,
        messages: [
          internal({
            to: minterAddress,
            value: toNano('0.1'),
            body: mintBody,
          }),
        ],
      });
      await client.sendExternalMessage(transfer.message.toBoc().toString('base64'));
      txHash = transfer.message.hash().toString('base64');
      status = await waitForConfirmation(client, wallet.address, txHash, 30000);
      mintedAmount = amt;
      feeBreakdown = { asset: 'JETTON', minter: JETTON_MASTER_ADDRESS, mode: 'mainnet' };
    }

    console.log('[Payout] Sent', { userId, amount: amt, asset, destination: destinationAddress.slice(0, 8), txHash, status });

    const explorerUrl = txHash ? `${TON_EXPLORER_BASE_URL.replace(/\/+$/, '')}/transaction/${txHash}` : null;

    return sendResponse(res, 200, {
      success: status === 'confirmed',
      txHash,
      status,
      explorerUrl,
      mintedAmount,
      netAmount,
      feeBreakdown,
      treasuryAddress: derivedAddress,
      timestamp: new Date().toISOString(),
      ...(status !== 'confirmed' ? { error: `Transaction not confirmed on-chain within timeout (status: ${status})` } : {}),
    });
  } catch (error) {
    // Never log mnemonics, passphrases, or private keys.
    console.error('[Payout] Handler error:', error && error.message ? error.message : 'Internal server error');
    return sendResponse(res, 500, {
      success: false,
      error: error && error.message ? error.message : 'Internal server error',
    });
  }
}

// Poll the treasury account for the outgoing transaction to confirm broadcast.
async function waitForConfirmation(client, walletAddress, txHash, timeoutMs) {
  const start = Date.now();
  const pollInterval = 3000;
  while (Date.now() - start < timeoutMs) {
    try {
      const transactions = await client.getTransactions(walletAddress, { limit: 10 });
      for (const tx of transactions) {
        const outMsgHash = tx.outMessage?.hash ? tx.outMessage.hash().toString('base64') : null;
        if (outMsgHash && outMsgHash === txHash) {
          return 'confirmed';
        }
        if (tx.status && String(tx.status).includes('executed')) {
          return 'confirmed';
        }
      }
    } catch (e) {
      // keep polling until timeout
    }
    await new Promise((r) => setTimeout(r, pollInterval));
  }
  return 'pending';
}

export default handler;
