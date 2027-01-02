'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');
const core = require('./klaviyoCore');

const SOLO_PASS_9_URL = 'https://www.creem.io/product/prod_34dKCEf27Tx4xWTisGufUx';
const TEAM_PASS_49_URL = 'https://www.creem.io/product/prod_1CENIyBiLdpYRZkObnGTce';
const CLAIM_URL = 'https://us-compliance-api.tryouraitools.com/claim';
const WEB_TOOL_URL = 'https://tryouraitools.com/tools/klaviyo-bill-cutter/?utm_source=vscode_mkt&utm_medium=ext&utm_campaign=klaviyo_suppress_2027';

const EXPENSE_NOTE = [
  'Quick ops savings request: I am using Klaviyo Suppress Safety Linter locally to audit our active-profile CSV exports before suppressing contacts (protecting recent buyers, flagging Apple MPP open-only profiles, and isolating disposable/typo/bounced emails).',
  'Remember: suppressing profiles removes them from active billing count, and plan downgrades must be adjusted manually inside Klaviyo billing settings.',
  `30-Day Solo Pass ($9 one-time, zero auto-renew): ${SOLO_PASS_9_URL}`,
  `90-Day Team Pass ($49 one-time, up to 5 devs, 15,000 API calls across 5 gateways, zero auto-renew): ${TEAM_PASS_49_URL}`,
  `Key Claim & mcp.json: ${CLAIM_URL}`,
  'Creem issues an instant PDF tax/VAT receipt at checkout for accounting.'
].join('\n');

let lastResult = null;
let lastSourceFile = '';
let treeProvider = null;
let diagnostics = null;
let promptedUpgrade = false;

function buildSummaryLines(res, filePath) {
  const s = res.summary;
  return [
    `File: ${filePath ? path.basename(filePath) : '(none)'}`,
    `Total Profiles: ${s.total} | Safe Suppress: ${s.suppressCount} (${s.botInvalid} bot/invalid, ${s.unengaged} unengaged)`,
    `Protected Recent Buyers: ${s.protectedBuyers} | Apple MPP Review: ${s.mppReview} | Keep Active: ${s.keepActive}`,
    `Est. Monthly Tier: $${s.beforeMonthlyUsd} -> $${s.afterMonthlyUsd} (Save ~$${s.savingsMonthlyUsd}/mo | ~$${s.savingsAnnualUsd}/yr)`,
    'Note: Conservative published Email Plan estimate; verify exact tier & manually downgrade plan in Klaviyo billing settings.'
  ];
}

function buildReportMarkdown(res, filePath) {
  const s = res.summary;
  const lines = [
    '# Klaviyo Suppress Safety & Tier-Cut Audit Report',
    '',
    `- Source CSV: \`${filePath ? path.basename(filePath) : 'unknown'}\``,
    `- Total Profiles Analyzed: **${s.total}**`,
    `- Safe to Suppress: **${s.suppressCount}** (Bot/Invalid/Bounce: ${s.botInvalid}, Unengaged: ${s.unengaged})`,
    `- Protected Recent Buyers (KEPT ACTIVE): **${s.protectedBuyers}**`,
    `- Apple MPP Open-Only (MANUAL REVIEW): **${s.mppReview}**`,
    `- Active Engaged Kept: **${s.keepActive}**`,
    `- Approximate Monthly Tier Impact: **$${s.beforeMonthlyUsd}/mo -> $${s.afterMonthlyUsd}/mo** (est. savings **~$${s.savingsMonthlyUsd}/mo**, **~$${s.savingsAnnualUsd}/yr**)`,
    '',
    '> Estimate note: Pricing brackets are conservative approximations of published Klaviyo Email Plans. Always confirm your active profile count and manually adjust your billing plan after suppressing contacts. Not affiliated with Klaviyo.',
    '',
    '## Optional Hosted Compliance Suite (Creem, Instant PDF/VAT Receipt)',
    `- 30-Day Solo Pass ($9 one-time, zero auto-renew): ${SOLO_PASS_9_URL}`,
    `- 90-Day Team Pass ($49 one-time, up to 5 devs, 15,000 calls across 5 gateways, zero auto-renew): ${TEAM_PASS_49_URL}`,
    `- Key Claim & mcp.json: ${CLAIM_URL}`,
    `- Interactive Web Calculator: ${WEB_TOOL_URL}`
  ];
  return lines.join('\n') + '\n';
}

function applyDiagnostics(uri, res) {
  if (!diagnostics || !uri) return;
  const items = [];
  for (const r of res.rows) {
    if (r.verdict === 'SUPPRESS_BOT_INVALID' || r.verdict === 'REVIEW_MPP_OPEN') {
      const lineIdx = Math.max(0, r.rowNum - 1);
      const sev = r.verdict === 'SUPPRESS_BOT_INVALID'
        ? vscode.DiagnosticSeverity.Warning
        : vscode.DiagnosticSeverity.Information;
      const d = new vscode.Diagnostic(
        new vscode.Range(lineIdx, 0, lineIdx, 80),
        `[Klaviyo ${r.verdict}] ${r.reason}`,
        sev
      );
      d.source = 'Klaviyo Suppress Guard';
      items.push(d);
    }
  }
  diagnostics.set(uri, items.slice(0, 500));
}

async function resolveCsvTarget() {
  const editor = vscode.window.activeTextEditor;
  if (editor && editor.document.uri.fsPath.toLowerCase().endsWith('.csv')) {
    return editor.document.uri;
  }
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    filters: { 'CSV Files': ['csv'] },
    openLabel: 'Select Klaviyo Profile Export CSV'
  });
  return picked && picked[0] ? picked[0] : null;
}

class AuditTreeProvider {
  constructor() {
    this._onDidChange = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._onDidChange.event;
  }
  refresh() { this._onDidChange.fire(); }
  getTreeItem(el) { return el; }
  getChildren() {
    if (!lastResult) {
      const item = new vscode.TreeItem('Run "Audit CSV Locally (Zero Upload)" to start');
      item.command = { command: 'klaviyoSuppress.scanCsv', title: 'Audit CSV' };
      return [item];
    }
    const items = buildSummaryLines(lastResult, lastSourceFile).map((line) => new vscode.TreeItem(line));
    const exportItem = new vscode.TreeItem('Export Safe Suppression CSV');
    exportItem.command = { command: 'klaviyoSuppress.exportSuppressCsv', title: 'Export Suppression CSV' };
    items.push(exportItem);
    const upgradeItem = new vscode.TreeItem('Unlock $9 Solo / $49 90d Team Pass (Creem)');
    upgradeItem.command = { command: 'klaviyoSuppress.openUpgrade', title: 'Unlock Pass' };
    items.push(upgradeItem);
    return items;
  }
}

function activate(context) {
  diagnostics = vscode.languages.createDiagnosticCollection('klaviyoSuppress');
  treeProvider = new AuditTreeProvider();
  context.subscriptions.push(
    diagnostics,
    vscode.window.registerTreeDataProvider('klaviyoSuppressView', treeProvider),
    vscode.commands.registerCommand('klaviyoSuppress.scanCsv', async () => {
      const uri = await resolveCsvTarget();
      if (!uri) return;
      const csvText = fs.readFileSync(uri.fsPath, 'utf8');
      lastResult = core.analyzeProfiles(csvText, { nowMs: Date.now() });
      lastSourceFile = uri.fsPath;
      applyDiagnostics(uri, lastResult);
      treeProvider.refresh();
      const s = lastResult.summary;
      const msg = `Klaviyo Audit: ${s.total} profiles | ${s.suppressCount} safe suppress | ${s.protectedBuyers} buyers protected | est. save ~$${s.savingsMonthlyUsd}/mo.`;
      if ((s.suppressCount > 0 || s.mppReview > 0) && !promptedUpgrade) {
        promptedUpgrade = true;
        const pick = await vscode.window.showInformationMessage(msg, 'Browser Free Score', 'Get $9 Solo (30d)', 'Get $49 Team (90d)');
        if (pick === 'Browser Free Score') vscode.env.openExternal(vscode.Uri.parse(WEB_TOOL_URL));
        else if (pick === 'Get $9 Solo (30d)') vscode.env.openExternal(vscode.Uri.parse(SOLO_PASS_9_URL));
        else if (pick === 'Get $49 Team (90d)') vscode.env.openExternal(vscode.Uri.parse(TEAM_PASS_49_URL));
      } else {
        vscode.window.showInformationMessage(msg);
      }
    }),
    vscode.commands.registerCommand('klaviyoSuppress.exportSuppressCsv', async () => {
      if (!lastResult) {
        await vscode.commands.executeCommand('klaviyoSuppress.scanCsv');
        if (!lastResult) return;
      }
      const ws = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
      const baseDir = ws ? ws.uri.fsPath : path.dirname(lastSourceFile);
      const outDir = path.join(baseDir, '.klaviyo-suppress-audit');
      fs.mkdirSync(outDir, { recursive: true });
      const outPath = path.join(outDir, 'safe-suppress-list.csv');
      fs.writeFileSync(outPath, core.buildSuppressCsv(lastResult), 'utf8');
      vscode.window.showInformationMessage(`Exported ${lastResult.suppressList.length} emails to ${outPath}. Manual plan downgrade required in Klaviyo billing.`);
    }),
    vscode.commands.registerCommand('klaviyoSuppress.exportReport', async () => {
      if (!lastResult) {
        await vscode.commands.executeCommand('klaviyoSuppress.scanCsv');
        if (!lastResult) return;
      }
      const ws = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders[0];
      const baseDir = ws ? ws.uri.fsPath : path.dirname(lastSourceFile);
      const outDir = path.join(baseDir, '.klaviyo-suppress-audit');
      fs.mkdirSync(outDir, { recursive: true });
      const outPath = path.join(outDir, 'tier-savings-report.md');
      fs.writeFileSync(outPath, buildReportMarkdown(lastResult, lastSourceFile), 'utf8');
      vscode.window.showInformationMessage(`Exported tier-savings audit report to ${outPath}.`);
    }),
    vscode.commands.registerCommand('klaviyoSuppress.openWebTool', () => {
      vscode.env.openExternal(vscode.Uri.parse(WEB_TOOL_URL));
    }),
    vscode.commands.registerCommand('klaviyoSuppress.openUpgrade', async () => {
      const choice = await vscode.window.showQuickPick([
        { label: '$9 One-Time 30d Solo Pass (zero auto-renew)', url: SOLO_PASS_9_URL },
        { label: '$49 One-Time 90d Team Pass (5 devs, 15,000 calls, zero auto-renew)', url: TEAM_PASS_49_URL },
        { label: 'Claim Key & Copy mcp.json', url: CLAIM_URL }
      ], { placeHolder: 'Select Hosted Compliance Pass (Creem PDF/VAT receipt)' });
      if (choice) vscode.env.openExternal(vscode.Uri.parse(choice.url));
    }),
    vscode.commands.registerCommand('klaviyoSuppress.copyExpenseNote', async () => {
      await vscode.env.clipboard.writeText(EXPENSE_NOTE);
      vscode.window.showInformationMessage('Copied 60s Manager Expense Note (instant PDF/VAT receipt via Creem).');
    })
  );
}

function deactivate() {}

module.exports = { activate, deactivate, buildReportMarkdown };
