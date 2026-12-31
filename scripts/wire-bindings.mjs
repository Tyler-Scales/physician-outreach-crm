#!/usr/bin/env node
/*
 * Connects the app to the data services that the Copilot Managed Runtime CLI
 * generated for this tenant, by rewriting src/data/bindings.ts.
 *
 *   npm run wire
 *
 * Run it after adding the three lists as data sources. It looks for generated
 * service classes whose names contain "physician", "referral" and "activit".
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'src', 'data', 'bindings.ts');
const candidates = [join(root, 'generated'), join(root, 'src', 'generated')];
const generatedDir = candidates.find((dir) => existsSync(dir));

if (!generatedDir) {
  console.error('No generated/ folder found. Add the lists first:\n  ms app add data-source --connector shared_sharepointonline --as table');
  process.exit(1);
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : /\.tsx?$/.test(name) && !/\.d\.ts$/.test(name) ? [path] : [];
  });
}

const services = [];
for (const file of walk(generatedDir)) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(/export\s+class\s+(\w+)/g)) {
    if (/static\s+async\s+getAll\b/.test(source)) services.push({ className: match[1], file });
  }
}

const roles = [
  { role: 'physicians', pattern: /physician/i, list: 'Outreach Physicians' },
  { role: 'referrals', pattern: /referral/i, list: 'Outreach Referrals' },
  { role: 'activities', pattern: /activit/i, list: 'Outreach Activities' },
];

const found = {};
const problems = [];
for (const { role, pattern, list } of roles) {
  const matches = services.filter((s) => pattern.test(s.className));
  if (matches.length === 1) found[role] = matches[0];
  else if (matches.length === 0) problems.push(`No generated service for the "${list}" list.`);
  else problems.push(`More than one generated service matches "${list}": ${matches.map((m) => m.className).join(', ')}.`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\nGenerated services found: ${services.map((s) => s.className).join(', ') || 'none'}`);
  console.error('Add the missing lists as table data sources, then run this again.');
  process.exit(1);
}

const importPath = (file) => {
  let path = relative(dirname(target), file).split(sep).join('/').replace(/\.tsx?$/, '');
  if (!path.startsWith('.')) path = './' + path;
  return path;
};

const hasSdk = existsSync(join(root, 'node_modules', '@microsoft', 'cmr-apps'));
const lines = [
  '// Written by scripts/wire-bindings.mjs for this tenant. Do not copy to the public repository.',
  ...roles.map(({ role }) => `import { ${found[role].className} } from '${importPath(found[role].file)}';`),
  ...(hasSdk ? ["import { getUser } from '@microsoft/cmr-apps/auth';"] : []),
  "import type { Services, TableService } from './sharepointStore';",
  '',
  'export const services: Services | null = {',
  ...roles.map(({ role }) => `  ${role}: ${found[role].className} as unknown as TableService,`),
  '};',
  '',
  hasSdk
    ? 'export const getUserName: (() => Promise<string>) | null = async () => (await getUser()).fullName;'
    : 'export const getUserName: (() => Promise<string>) | null = null;',
  '',
];

writeFileSync(target, lines.join('\n'));
console.log('Connected to SharePoint:');
for (const { role, list } of roles) console.log(`  ${list} -> ${found[role].className}`);
if (!hasSdk) console.log('\nNote: @microsoft/cmr-apps is not installed, so the signed-in user name will be blank.');
