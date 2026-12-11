import type http from 'node:http';
import { generateAiFarmLayout, generateComponentAdvice } from './farm-architect-service.ts';

async function parseJsonBody(req: http.IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString();
      if (body.length > 256 * 1024) {
        reject(new Error('Request body too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(payload));
}

export async function handleFarmArchitectApiRoute(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  pathname: string,
): Promise<boolean> {
  if (!pathname.startsWith('/api/farm-architect')) return false;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    res.end();
    return true;
  }

  if (pathname === '/api/farm-architect/generate' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const layout = await generateAiFarmLayout({
        prompt: body?.prompt,
        landArea: typeof body?.landArea === 'number' ? body.landArea : Number(body?.landArea) || undefined,
        landUnit: body?.landUnit === 'hectares' ? 'hectares' : 'acres',
        location: body?.location,
        language: body?.language,
      });
      sendJson(res, 200, { ok: true, layout });
      return true;
    } catch (err: any) {
      console.error('[Farm Architect Generate Error]', err);
      sendJson(res, 400, {
        ok: false,
        error: err?.message || 'Unable to generate 3D farm layout right now. Please try again.',
      });
      return true;
    }
  }

  if (pathname === '/api/farm-architect/advise' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const advice = await generateComponentAdvice({
        componentType: body?.componentType,
        componentLabel: body?.componentLabel,
        dimensions: body?.dimensions,
        farmName: body?.farmName,
        landArea: body?.landArea,
        landUnit: body?.landUnit,
        location: body?.location,
        neighboringTypes: body?.neighboringTypes,
        language: body?.language,
      });
      sendJson(res, 200, { ok: true, advice });
      return true;
    } catch (err: any) {
      console.error('[Farm Architect Advise Error]', err);
      sendJson(res, 400, {
        ok: false,
        error: err?.message || 'Unable to load AI component advice right now.',
      });
      return true;
    }
  }

  return false;
}
