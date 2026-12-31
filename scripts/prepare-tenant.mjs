#!/usr/bin/env node
/*
 * Turns a fresh copy of the public repository into one tenant's own copy.
 *
 *   node scripts/prepare-tenant.mjs
 *
 * 1. Removes the public repository's Git history and remote, so the Copilot
 *    Managed Runtime CLI can attach the tenant's platform-managed repository.
 * 2. Stops ignoring the tenant-specific files (ms.config.json, generated/),
 *    which have to be committed in the tenant's copy for the platform to build it.
 *
 * Refuses to run in a folder that is already registered as an app.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

if (existsSync(join(root, 'ms.config.json'))) {
  console.error('This folder already has ms.config.json, so it is already registered as an app. Nothing changed.');
  process.exit(1);
}

const gitDir = join(root, '.git');
if (existsSync(gitDir)) {
  rmSync(gitDir, { recursive: true, force: true });
  console.log('Removed the public repository history (.git).');
}

const ignorePath = join(root, '.gitignore');
const ignore = readFileSync(ignorePath, 'utf8');
const marker = '# --- upstream-only';
const cut = ignore.indexOf(marker);
if (cut >= 0) {
  writeFileSync(ignorePath, ignore.slice(0, cut).trimEnd() + '\n');
  console.log('Tenant files (ms.config.json, generated/) will now be committed.');
} else {
  console.log('.gitignore was already prepared.');
}

console.log('\nNext: ms app init --display-name "Physician Outreach" --repo native');
