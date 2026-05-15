/**
 * Test chatbot dataset: for each intent's pattern, normalize and matchIntent;
 * expect the matched intent to be the same. Report failures.
 * Run from backend: npx tsx scripts/test-intents.ts
 */
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { loadIntents, normalize, matchIntent } from '../src/controllers/chatbotController';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function main() {
  const dataPath = path.resolve(__dirname, '..', 'data', 'chatbot_intents.json');
  if (!fs.existsSync(dataPath)) {
    console.error('chatbot_intents.json not found at', dataPath);
    process.exit(1);
  }

  const intents = loadIntents();
  const failures: { intentTag: string; pattern: string; got: string | null; queryNorm: string }[] = [];
  let total = 0;

  for (const intent of intents) {
    const patterns = intent.patterns || [];
    for (const pattern of patterns) {
      total++;
      const queryNorm = normalize(pattern);
      const matched = matchIntent(queryNorm, intents);
      const expectedTag = intent.tag;
      const gotTag = matched?.tag ?? null;
      if (gotTag !== expectedTag) {
        failures.push({
          intentTag: expectedTag,
          pattern: pattern.slice(0, 80) + (pattern.length > 80 ? '...' : ''),
          got: gotTag,
          queryNorm: queryNorm.slice(0, 80) + (queryNorm.length > 80 ? '...' : '')
        });
      }
    }
  }

  console.log('=== Chatbot dataset test ===');
  console.log('Total patterns:', total);
  console.log('Failures:', failures.length);
  if (failures.length === 0) {
    console.log('OK: all patterns match their intent.');
    return;
  }
  console.log('\n--- Failed (expected intent -> pattern | got intent) ---');
  const byIntent: Record<string, typeof failures> = {};
  for (const f of failures) {
    if (!byIntent[f.intentTag]) byIntent[f.intentTag] = [];
    byIntent[f.intentTag].push(f);
  }
  for (const [tag, list] of Object.entries(byIntent).sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`\n[${tag}] (${list.length} failures)`);
    for (const f of list.slice(0, 15)) {
      console.log(`  pattern: "${f.pattern}"`);
      console.log(`  norm:    "${f.queryNorm}"`);
      console.log(`  got:     ${f.got}`);
    }
    if (list.length > 15) console.log(`  ... and ${list.length - 15} more`);
  }
  process.exit(1);
}

main();
