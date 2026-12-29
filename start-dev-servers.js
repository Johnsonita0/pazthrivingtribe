#!/usr/bin/env node
/**
 * Start Development Servers
 * Starts both Vite and API dev server in separate processes
 * 
 * Usage: npm run dev:start (add to package.json if needed)
 * Or: node start-dev-servers.js
 */

import { spawn } from 'child_process';
import process from 'process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let viteServer;
let shuttingDown = false;

console.log(`
╔════════════════════════════════════════════════════════════╗
║  Starting PAZ Thriving Tribe Development Environment       ║
╚════════════════════════════════════════════════════════════╝
`);

// Start API dev server
console.log('▶ Starting API Development Server (port 3001)...');
const apiServer = spawn(process.execPath, [path.join(__dirname, 'api-dev-server.js')], {
  stdio: 'inherit',
  cwd: __dirname,
  shell: false
});

// Wait a moment for API server to start, then start Vite
setTimeout(() => {
  console.log('\n▶ Starting Vite Development Server (port 5173)...\n');
  viteServer = spawn(process.execPath, [path.join(__dirname, 'node_modules', 'vite', 'bin', 'vite.js')], {
    stdio: 'inherit',
    cwd: __dirname,
    shell: false
  });

  viteServer.on('error', (error) => {
    console.error('Failed to start Vite server:', error);
    shutdown();
  });
  viteServer.on('exit', (code, signal) => {
    if (!shuttingDown) {
      if (code !== 0) console.error(`Vite stopped unexpectedly (code ${code ?? 'unknown'}, signal ${signal || 'none'}).`);
      shutdown();
    }
  });
}, 1000);

apiServer.on('error', (error) => {
  console.error('Failed to start API server:', error);
  shutdown();
});

apiServer.on('exit', (code, signal) => {
  if (!shuttingDown) {
    if (code !== 0) console.error(`API server stopped unexpectedly (code ${code ?? 'unknown'}, signal ${signal || 'none'}).`);
    shutdown();
  }
});

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearTimeout(startTimer);
  console.log('\n\nShutting down development servers...');
  [viteServer, apiServer].forEach((child) => {
    if (child && !child.killed) child.kill();
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
