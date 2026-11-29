// api/cinema/stream-reward.js
// Vercel native serverless function entry point for /api/cinema/stream-reward.
// Re-exports the handler from vercel-api/cinema/stream-reward.js so Vercel
// natively executes POST/OPTIONS requests against this route.
import handler from '../../vercel-api/cinema/stream-reward.js';

export default handler;
