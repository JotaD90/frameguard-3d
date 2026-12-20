#!/usr/bin/env node
import { open, stat } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { compareReports } from '../src/index.js';

const MAX_BYTES = 1024 * 1024;
const HELP = [
  'Usage: node scripts/check-regression.mjs BEFORE.json AFTER.json [options]',
  '  --max-fps-drop PCT       Maximum average FPS drop (default 5)',
  '  --max-low-drop PCT       Maximum 1% low FPS drop (default 10)',
  '  --max-p95-rise PCT       Maximum p95 frame time increase (default 8)',
  '  --allow-software         Permit relative software-to-software checks only',
  '  --help                   Show this help',
  'Outputs JSON. Exit: 0 pass, 1 regression, 2 not comparable, 3 bad input.'
].join('\n');

function budget(value, fallback, option) {
  if (value === undefined) return fallback;
  if (!/^\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(Number(value)) || Number(value) > 100)
    throw new Error(option + ' must be a percentage from 0 to 100');
  return Number(value);
}

async function readReport(path, role) {
  try {
    const initial = await stat(path);
    if (!initial.isFile() || initial.size > MAX_BYTES) throw new Error();
    const file = await open(path, 'r');
    try {
      const current = await file.stat();
      if (!current.isFile() || current.size > MAX_BYTES) throw new Error();
      const bytes = Buffer.alloc(MAX_BYTES + 1);
      let offset = 0;
      while (offset < bytes.length) {
        const {bytesRead} = await file.read(bytes, offset, bytes.length - offset, offset);
        if (!bytesRead) break;
        offset += bytesRead;
      }
      if (offset > MAX_BYTES) throw new Error();
      return JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes.subarray(0, offset)));
    } finally { await file.close(); }
  } catch {
    throw new Error(role + ' must be a readable UTF-8 JSON file (maximum 1 MiB)');
  }
}

function finish(status, code, details) {
  process.stdout.write(JSON.stringify({version:1, status, ...details}, null, 2) + '\n');
  process.exitCode = code;
}

try {
  const {values, positionals} = parseArgs({
    options: {
      help:{type:'boolean'}, 'allow-software':{type:'boolean'},
      'max-fps-drop':{type:'string'}, 'max-low-drop':{type:'string'}, 'max-p95-rise':{type:'string'},
    },
    allowPositionals:true
  });
  if (values.help) {
    console.log(HELP);
  } else {
    if (positionals.length !== 2) throw new Error('Exactly two report files are required; see --help');
    const budgets = {
      meanFpsDropPercent: budget(values['max-fps-drop'], 5, '--max-fps-drop'),
      onePercentLowDropPercent: budget(values['max-low-drop'], 10, '--max-low-drop'),
      p95FrameMsRisePercent: budget(values['max-p95-rise'], 8, '--max-p95-rise'),
    };
    const [before, after] = await Promise.all(positionals.map((p,i)=>readReport(p, i?'Candidate':'Baseline')));
    const comparison = compareReports(before, after);
    const blockers = [...comparison.blockers];
    const software = before.graphics.classification === 'software' || after.graphics.classification === 'software';
    if (software && !values['allow-software']) blockers.push('Software rendering only supports relative checks; pass --allow-software to opt in.');
    if (comparison.compatible && !Object.values(comparison.changes).every(Number.isFinite)) blockers.push('Missing usable comparison metrics.');
    if (blockers.length) {
      finish('blocked', 2, {blockers, changes:null, notes:comparison.notes});
    } else {
      const {changes, notes} = comparison;
      const regressions = [
        ['meanFpsDropPercent', -changes.meanFpsPercent],
        ['onePercentLowDropPercent', -changes.onePercentLowFpsPercent],
        ['p95FrameMsRisePercent', changes.p95FrameMsPercent],
      ].filter(([metric, observed])=>observed > budgets[metric])
       .map(([metric, observed])=>({metric, observed, limit:budgets[metric]}));
      finish(regressions.length?'regression':'passed', regressions.length?1:0, {
        evidence:software?'software-relative':'likely-hardware', changes, budgets, regressions, notes
      });
    }
  }
} catch (error) {
  finish('invalid', 3, {error:error.message, changes:null});
}
