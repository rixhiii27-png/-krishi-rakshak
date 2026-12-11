import fs from 'fs';
import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { handleGeminiApiRoute } from '../../server/gemini-router';
import { handleMarketApiRoute } from '../../server/market-router';
import { handleSchemesApiRoute } from '../../server/schemes-router';
import { handleExpertApiRoute } from '../../server/expert-router';
import { handleSatelliteApiRoute } from '../../server/satellite-router';
import { handleCropApiRoute } from '../../server/crop-router';
import { handleNewsApiRoute } from '../../server/news-router';
import { handleSmartFarmApiRoute } from '../../server/smart-farm-router';
import { handleFarmArchitectApiRoute } from '../../server/farm-architect-router';

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'api-middleware',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          const url = new URL(req.url || '/', 'http://localhost');
          if (url.pathname === '/health' || url.pathname === '/api/health' || url.pathname === '/ping') {
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ status: 'ok', app: 'KRISHI RAKSHAK', timestamp: new Date().toISOString() }));
            return;
          }
          if (url.pathname.startsWith('/api/gemini')) {
            try {
              const handled = await handleGeminiApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Gemini API middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/market')) {
            try {
              const handled = await handleMarketApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Market API middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/schemes')) {
            try {
              const handled = await handleSchemesApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Schemes API middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/expert')) {
            try {
              const handled = await handleExpertApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Expert API middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/satellite')) {
            try {
              const handled = await handleSatelliteApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Satellite API middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/crop')) {
            try {
              const handled = await handleCropApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Crop API middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/news')) {
            try {
              const handled = await handleNewsApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('News API middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/smart-farm')) {
            try {
              const handled = await handleSmartFarmApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Smart Farm API middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/farm-architect')) {
            try {
              const handled = await handleFarmArchitectApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Farm Architect API middleware error:', err);
            }
          }
          next();
        });
      },
      configurePreviewServer(server) {
        server.middlewares.use(async (req, res, next) => {
          const url = new URL(req.url || '/', 'http://localhost');
          if (url.pathname === '/health' || url.pathname === '/api/health' || url.pathname === '/ping') {
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ status: 'ok', app: 'KRISHI RAKSHAK', timestamp: new Date().toISOString() }));
            return;
          }
          if (url.pathname.startsWith('/api/gemini')) {
            try {
              const handled = await handleGeminiApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Gemini API preview middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/market')) {
            try {
              const handled = await handleMarketApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Market API preview middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/schemes')) {
            try {
              const handled = await handleSchemesApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Schemes API preview middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/expert')) {
            try {
              const handled = await handleExpertApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Expert API preview middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/satellite')) {
            try {
              const handled = await handleSatelliteApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Satellite API preview middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/crop')) {
            try {
              const handled = await handleCropApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Crop API preview middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/news')) {
            try {
              const handled = await handleNewsApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('News API preview middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/smart-farm')) {
            try {
              const handled = await handleSmartFarmApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Smart Farm API preview middleware error:', err);
            }
          }
          if (url.pathname.startsWith('/api/farm-architect')) {
            try {
              const handled = await handleFarmArchitectApiRoute(req, res, url.pathname);
              if (handled) return;
            } catch (err) {
              console.error('Farm Architect API preview middleware error:', err);
            }
          }
          next();
        });
      },
    },
    {
      name: 'sync-dist-to-replit',
      closeBundle() {
        const rootDist = path.resolve(import.meta.dirname, '../../dist');
        const croplensDist = path.resolve(import.meta.dirname, 'dist');
        const replitDist = path.resolve(import.meta.dirname, 'dist/public');
        if (fs.existsSync(rootDist)) {
          fs.mkdirSync(replitDist, { recursive: true });
          fs.cpSync(rootDist, replitDist, { recursive: true });
          fs.cpSync(rootDist, croplensDist, { recursive: true });
        }
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@assets': path.resolve(
        import.meta.dirname,
        '..',
        '..',
        'attached_assets',
      ),
    },
    dedupe: ['react', 'react-dom'],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, '../../dist'),
    emptyOutDir: true,
    reportCompressedSize: false,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/three/')) {
            return 'vendor-three';
          }
          if (id.includes('node_modules/firebase/') || id.includes('node_modules/@firebase/')) {
            return 'vendor-firebase';
          }
          if (id.includes('node_modules/recharts/') || id.includes('node_modules/d3-')) {
            return 'vendor-charts';
          }
          if (id.includes('node_modules/lucide-react/')) {
            return 'vendor-icons';
          }
          if (id.includes('node_modules/framer-motion/')) {
            return 'vendor-motion';
          }
          if (id.includes('node_modules/leaflet/')) {
            return 'vendor-leaflet';
          }
        },
      },
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    fs: {
      allow: [path.resolve(import.meta.dirname, '../..')],
    },
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
  },
});
