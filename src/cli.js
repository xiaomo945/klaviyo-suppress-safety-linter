#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const core = require('./klaviyoCore');

const filePath = process.argv[2];
if (!filePath || !fs.existsSync(filePath)) {
  console.error('Usage: node src/cli.js <klaviyo-profiles.csv>');
  process.exit(1);
}

const csvText = fs.readFileSync(filePath, 'utf8');
const res = core.analyzeProfiles(csvText, { nowMs: Date.now() });
const s = res.summary;
console.log(JSON.stringify({
  summary: s,
  note: 'Conservative published Email Plan estimate; manually adjust billing tier in Klaviyo after suppressing profiles. Not affiliated with Klaviyo.',
  soloPass9: 'https://www.creem.io/product/prod_34dKCEf27Tx4xWTisGufUx',
  teamPass49: 'https://www.creem.io/product/prod_1CENIyBiLdpYRZkObnGTce',
  claim: 'https://us-compliance-api.tryouraitools.com/claim'
}, null, 2));
