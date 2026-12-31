#!/usr/bin/env node
/*
 * Creates the three SharePoint lists from lists.schema.json using the
 * CLI for Microsoft 365 (https://pnp.github.io/cli-microsoft365).
 *
 *   npm install -g @pnp/cli-microsoft365
 *   m365 setup        (first time in a tenant: registers the CLI's Entra app)
 *   m365 login
 *   node scripts/create-lists.mjs --site https://contoso.sharepoint.com/sites/outreach
 *
 * Add --dry-run to print the commands without running them.
 * Safe to run twice: existing lists and columns are left as they are.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const site = args[args.indexOf('--site') + 1];

if (!args.includes('--site') || !site || !/^https:\/\/[^/]+\.sharepoint\.[a-z.]+\/.*/i.test(site)) {
  console.error('Give the SharePoint site: --site https://<tenant>.sharepoint.com/sites/<site>');
  process.exit(1);
}

const schema = JSON.parse(readFileSync(join(root, 'lists.schema.json'), 'utf8'));

function m365(commandArgs, { allowFailure = false } = {}) {
  if (dryRun) {
    console.log('m365 ' + commandArgs.map((a) => (/[\s<>"]/.test(a) ? `'${a}'` : a)).join(' '));
    return '';
  }
  try {
    return execFileSync('m365', commandArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    if (allowFailure) return null;
    console.error(`\nCommand failed: m365 ${commandArgs.join(' ')}\n${error.stderr || error.message}`);
    process.exit(1);
  }
}

function fieldXml(column) {
  const base = `DisplayName="${column.name}" Name="${column.name}" StaticName="${column.name}"`;
  const indexed = column.indexed ? ' Indexed="TRUE"' : '';
  if (column.type === 'Number') return `<Field Type="Number" ${base} Decimals="0" Min="0"${indexed} />`;
  if (column.type === 'Note') return `<Field Type="Note" ${base} NumLines="6" RichText="FALSE" />`;
  return `<Field Type="Text" ${base} MaxLength="255"${indexed} />`;
}

for (const list of schema.lists) {
  const exists = dryRun ? null : m365(['spo', 'list', 'get', '--webUrl', site, '--title', list.title, '--output', 'json'], { allowFailure: true });
  if (exists) {
    console.log(`List "${list.title}" already exists.`);
  } else {
    m365(['spo', 'list', 'add', '--webUrl', site, '--title', list.title, '--baseTemplate', 'GenericList']);
    console.log(`Created list "${list.title}".`);
  }

  let existingFields = new Set();
  if (!dryRun) {
    const raw = m365(['spo', 'field', 'list', '--webUrl', site, '--listTitle', list.title, '--output', 'json']);
    existingFields = new Set(JSON.parse(raw).map((f) => f.InternalName));
  }

  for (const column of list.columns) {
    if (existingFields.has(column.name)) {
      console.log(`  ${column.name}: already there`);
      continue;
    }
    m365(['spo', 'field', 'add', '--webUrl', site, '--listTitle', list.title, '--xml', fieldXml(column), '--options', 'AddFieldToDefaultView']);
    console.log(`  ${column.name}: added (${column.type})`);
  }
}

console.log(dryRun ? '\nDry run only. Nothing was changed.' : '\nLists are ready.');
