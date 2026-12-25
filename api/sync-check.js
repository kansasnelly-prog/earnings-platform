// api/sync-check.js
// Native Vercel serverless function: GET /api/sync-check
// Reports which runtime environment variables are present (booleans only) and
// the public key derived from SOLANA_ADMIN_PRIVATE_KEY. No secrets are returned.
import { Keypair } from '@solana/web3.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function isSet(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function sendResponse(res, statusCode, data) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json', ...corsHeaders });
  res.end(JSON.stringify(data));
}

function deriveSolanaPublicKey(secret) {
  try {
    const raw = Buffer.from(secret.trim(), 'base64');
    const kp = Keypair.fromSecretKey(raw);
    return { publicKey: kp.publicKey.toBase58(), keyBytes: raw.length };
  } catch (e) {
    return { error: e && e.message ? e.message : 'invalid key' };
  }
}

async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    sendResponse(res, 200, { success: true });
    return;
  }
  if (req.method !== 'GET') {
    sendResponse(res, 405, { error: 'Method Not Allowed' });
    return;
  }

  const adminKey = process.env.SOLANA_ADMIN_PRIVATE_KEY || '';
  const mnemonic = process.env.TREASURY_MNEMONIC || '';
  const data = {
    ok: true,
    deployment: {
      env: process.env.VERCEL_ENV || 'local',
      region: process.env.VERCEL_REGION || null,
      commit: isSet(process.env.VERCEL_GIT_COMMIT_SHA) ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 12) : null,
      ref: process.env.VERCEL_GIT_COMMIT_REF || null,
      node: process.version,
    },
    env: {
      SOLANA_ADMIN_PRIVATE_KEY: isSet(adminKey),
      SOURCE_WALLET_PRIVATE_KEY: isSet(process.env.SOURCE_WALLET_PRIVATE_KEY),
      TREASURY_MNEMONIC: isSet(mnemonic),
      MASTER_WALLET: isSet(process.env.MASTER_WALLET),
      SUPABASE_SERVICE_ROLE_KEY: isSet(process.env.SUPABASE_SERVICE_ROLE_KEY),
      VERCEL_ENV: isSet(process.env.VERCEL_ENV),
      VITE_SUPABASE_URL: isSet(process.env.VITE_SUPABASE_URL),
      TELEGRAM_BOT_TOKEN: isSet(process.env.TELEGRAM_BOT_TOKEN),
      TELEGRAM_CHAT_ID: isSet(process.env.TELEGRAM_CHAT_ID),
      TON_MAINNET_RPC_URL: isSet(process.env.TON_MAINNET_RPC_URL),
      TON_CENTER_API_KEY: isSet(process.env.TON_CENTER_API_KEY),
      TREASURY_EXPECTED_ADDRESS: isSet(process.env.TREASURY_EXPECTED_ADDRESS),
      TREASURY_BIP39_PASSPHRASE: isSet(process.env.TREASURY_BIP39_PASSPHRASE),
      JETTON_MASTER_ADDRESS: isSet(process.env.JETTON_MASTER_ADDRESS),
    },
    solanaAdminPublicKey: isSet(adminKey) ? deriveSolanaPublicKey(adminKey) : null,
    diagnostics: {
      treasuryMnemonicWords: isSet(mnemonic) ? mnemonic.trim().split(/\s+/).length : 0,
      treasuryExpectedAddressValue: process.env.TREASURY_EXPECTED_ADDRESS || null,
    },
    timestamp: new Date().toISOString(),
  };

  sendResponse(res, 200, data);
}

export default handler;
