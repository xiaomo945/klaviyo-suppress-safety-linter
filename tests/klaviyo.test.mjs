import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const core = require('../src/klaviyoCore.js');
const ROOT = path.resolve(import.meta.dirname, '..');

test('protects recent buyer, flags Apple MPP, suppresses bot/invalid and unengaged', () => {
  const csv = [
    'Email,Last Order Date,Total Orders,Last Click Date,Last Open Date,Bounced,Apple MPP',
    'vip@example.com,2026-11-15,3,,,false,false',
    'bot@mailinator.com,,,2026-12-01,,false,false',
    'typo@gmial.com,,,,,false,false',
    'bounced@example.com,2026-12-20,1,,,hard bounce,false',
    'mpp@icloud.com,,,,2026-12-20,false,true',
    'cold@example.com,2024-01-01,1,2024-02-01,2024-02-01,false,false',
    'active@example.com,,,2026-12-10,2026-12-10,false,false'
  ].join('\n');

  const res = core.analyzeProfiles(csv, { nowMs: Date.parse('2026-12-29T00:00:00Z') });
  assert.equal(res.summary.total, 7);
  assert.equal(res.summary.protectedBuyers, 1);
  assert.equal(res.summary.botInvalid, 3);
  assert.equal(res.summary.mppReview, 1);
  assert.equal(res.summary.unengaged, 1);
  assert.equal(res.summary.keepActive, 1);
  assert.equal(res.suppressList.length, 4);

  const supCsv = core.buildSuppressCsv(res);
  assert.ok(supCsv.includes('bot@mailinator.com'));
  assert.ok(!supCsv.includes('vip@example.com'));
  assert.ok(!supCsv.includes('mpp@icloud.com'));
});

test('estimates billing tier savings conservatively and enforces redlines', () => {
  assert.equal(core.estimateMonthlyUsd(250), 0);
  assert.equal(core.estimateMonthlyUsd(500), 20);
  assert.equal(core.estimateMonthlyUsd(10000), 150);
  assert.equal(core.estimateMonthlyUsd(15000), 250);

  const forbidden = /\b(Permanent|Lifetime|Forever|Perpetual|PayPal|useaitools\.me|workers\.dev|prod_4jslo|prod_6NCT|prod_3jJI|prod_7O6F|Zero-PII|RAM-only)\b|\u2014|49\/yr|19\/mo|3 free|5 free/i;
  for (const rel of ['package.json', 'README.md', 'CHANGELOG.md', 'src/extension.js', 'src/cli.js', 'src/klaviyoCore.js']) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!forbidden.test(content), `Redline hit in ${rel}`);
  }
});
