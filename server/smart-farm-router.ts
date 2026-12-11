import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  generateSmartFarmPlan,
  generateCropRecommendations,
  generateSoilAndNutrientGuidance,
  askSmartFarmAssistant,
} from './smart-farm-service.ts';

function readJsonBody(req: IncomingMessage, maxBytes = 256 * 1024): Promise<any> {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

export async function handleSmartFarmApiRoute(
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
): Promise<boolean> {
  if (!pathname.startsWith('/api/smart-farm')) {
    return false;
  }

  if (req.method === 'GET' && pathname === '/api/smart-farm/status') {
    sendJson(res, 200, {
      status: 'ok',
      service: 'Krishi Rakshak Smart Farming Intelligence API',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      endpoints: [
        '/api/smart-farm/plan',
        '/api/smart-farm/crop-recommendations',
        '/api/smart-farm/soil-analysis',
        '/api/smart-farm/assistant',
      ],
    });
    return true;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return true;
  }

  let body: any;
  try {
    body = await readJsonBody(req);
  } catch (err: any) {
    sendJson(res, 400, { error: err?.message || 'Invalid JSON body' });
    return true;
  }

  try {
    if (pathname === '/api/smart-farm/plan') {
      if (!body?.farmName || typeof body.farmName !== 'string') {
        sendJson(res, 400, { error: 'farmName is required' });
        return true;
      }
      const data = await generateSmartFarmPlan(body);
      sendJson(res, 200, data);
      return true;
    }

    if (pathname === '/api/smart-farm/crop-recommendations') {
      const data = await generateCropRecommendations(body || {});
      sendJson(res, 200, data);
      return true;
    }

    if (pathname === '/api/smart-farm/soil-analysis') {
      const data = await generateSoilAndNutrientGuidance(body || {});
      sendJson(res, 200, data);
      return true;
    }

    if (pathname === '/api/smart-farm/assistant') {
      if (!body?.question || typeof body.question !== 'string') {
        sendJson(res, 400, { error: 'question is required' });
        return true;
      }
      const data = await askSmartFarmAssistant(body);
      sendJson(res, 200, data);
      return true;
    }

    sendJson(res, 404, { error: 'Smart Farm endpoint not found' });
    return true;
  } catch (err: any) {
    console.error(`[SmartFarm API] Error on ${pathname}:`, err?.message || err);
    const status = String(err?.message || '').includes('GEMINI_API_KEY') ? 503 : 500;
    sendJson(res, status, {
      error: err?.message || 'Smart Farming AI request failed',
      retryable: status !== 503,
    });
    return true;
  }
}
