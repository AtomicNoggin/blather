// Simple wrapper to run the TypeScript server
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Check if esbuild-register is available
const hasRegister = fs.existsSync(path.join(__dirname, 'node_modules', 'esbuild-register'));

console.log('Starting Blather Backend Server...\n');

if (hasRegister) {
  // Use esbuild-register for TypeScript support
  spawn('node', ['--require', 'esbuild-register', path.join(__dirname, 'src/server/server.ts')], {
    stdio: 'inherit',
    shell: true,
  }).on('close', code => {
    console.log(`Backend server exited with code ${code}`);
    process.exit(code);
  });
} else {
  console.warn(
    'esbuild-register not found. Please install it: npm install --save-dev esbuild-register'
  );
  console.log('Alternatively, compile the TypeScript first and run the compiled JS.');

  // Fallback: suggest compilation
  spawn('npx', ['tsx', path.join(__dirname, 'src/server/server.ts')], {
    stdio: 'inherit',
    shell: true,
  }).on('close', code => {
    console.log(`Backend server exited with code ${code}`);
    process.exit(code);
  });
}
