#!/usr/bin/env node
// Дев-скрипт (Node, вне рантайма приложения — не нарушает «ноль зависимостей»
// в браузере). docs/stages/STAGE_22.md §5: macOS/Windows регистронезависимы,
// боевой Linux-хостинг (GitHub Pages и т.п.) — нет. Импорт файла с неверным
// регистром буквы в имени работает локально и падает после деплоя.
//
// Проверяет, что регистр каждого относительного import/from/src/href/
// new URL(...) в src/, styles/, tests/, index.html побайтово совпадает
// с реальным именем файла на диске (сравнение через fs.readdirSync, а не
// fs.existsSync — та не различает регистр на case-insensitive ФС).
//
// Запуск: node scripts/check-import-case.js

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const REF_PATTERNS = [
  /\bfrom\s+['"](\.[^'"]+)['"]/g,
  /\bimport\(\s*['"](\.[^'"]+)['"]\s*\)/g,
  /\bimport\s+['"](\.[^'"]+)['"]/g,
  /new URL\(\s*['"](\.[^'"]+)['"]/g,
  /\b(?:src|href)="(\.[^"]+)"/g,
];

const SCAN_EXT = new Set(['.js', '.html', '.css']);
const errors = [];

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

// Проверяет РЕГИСТР каждого сегмента пути через listing родительской
// директории — единственный надёжный способ на case-insensitive ФС (macOS).
function resolveExactCase(fromFile, relPath) {
  const segments = relPath.split('/').filter((s) => s !== '.');
  let dir = dirname(fromFile);
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const isLast = i === segments.length - 1;
    if (seg === '..') {
      dir = dirname(dir);
      continue;
    }
    let entries;
    try {
      entries = readdirSync(dir);
    } catch {
      return { ok: false, reason: `directory does not exist: ${relative(ROOT, dir)}` };
    }
    if (isLast) {
      // import.meta.url без расширения не встречается в проекте — сегмент
      // всегда полное имя файла, включая расширение.
      if (!entries.includes(seg)) {
        const ciMatch = entries.find((e) => e.toLowerCase() === seg.toLowerCase());
        return {
          ok: false,
          reason: ciMatch
            ? `case mismatch: referenced "${seg}", actual file is "${ciMatch}"`
            : `file not found: "${seg}" in ${relative(ROOT, dir)}`,
        };
      }
      return { ok: true };
    }
    if (!entries.includes(seg)) {
      const ciMatch = entries.find((e) => e.toLowerCase() === seg.toLowerCase());
      return {
        ok: false,
        reason: ciMatch
          ? `case mismatch: referenced "${seg}", actual dir is "${ciMatch}"`
          : `directory not found: "${seg}" in ${relative(ROOT, dir)}`,
      };
    }
    dir = join(dir, seg);
  }
  return { ok: true };
}

const files = walk(ROOT).filter((f) => SCAN_EXT.has(f.slice(f.lastIndexOf('.'))));

for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const pattern of REF_PATTERNS) {
    pattern.lastIndex = 0;
    let m;
    while ((m = pattern.exec(text))) {
      const refPath = m[1];
      // Query/hash в проекте не встречаются, но на всякий случай отрезаем.
      const clean = refPath.split(/[?#]/)[0];
      const result = resolveExactCase(file, clean);
      if (!result.ok) {
        errors.push(`${relative(ROOT, file)}: "${refPath}" — ${result.reason}`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error(`✗ ${errors.length} case mismatch(es) found:\n`);
  for (const e of errors) console.error(`  ${e}`);
  process.exit(1);
} else {
  console.log(`✓ Checked ${files.length} files — all relative import/src/href paths match on-disk case exactly.`);
}
