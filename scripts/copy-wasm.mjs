import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'public');

if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

// 1. Salin sql-wasm.wasm untuk pembaca SQLite WebAssembly
const srcWasm = path.join(rootDir, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
const destWasm = path.join(publicDir, 'sql-wasm.wasm');
if (fs.existsSync(srcWasm)) {
  fs.copyFileSync(srcWasm, destWasm);
  console.log('[copy-wasm] Berhasil menyalin sql-wasm.wasm ke folder public/');
}

// 2. Salin standard_fonts & cmaps pdfjs-dist agar pembacaan PDF ARKAS 4 bebas error font standar
function copyDirSync(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

const pdfjsPublicDir = path.join(publicDir, 'pdfjs');
copyDirSync(
  path.join(rootDir, 'node_modules', 'pdfjs-dist', 'standard_fonts'),
  path.join(pdfjsPublicDir, 'standard_fonts')
);
copyDirSync(
  path.join(rootDir, 'node_modules', 'pdfjs-dist', 'cmaps'),
  path.join(pdfjsPublicDir, 'cmaps')
);
console.log('[copy-wasm] Berhasil menyalin aset pdfjs standard_fonts & cmaps ke public/pdfjs/');
