# Klaviyo Suppress Safety & Tier-Cut CSV Linter

> **Free Local Preflight** (CSV stays on disk) | **[Free Browser Score + Web Calculator](https://tryouraitools.com/tools/klaviyo-bill-cutter/?utm_source=github&utm_medium=readme_top&utm_campaign=klaviyo_suppress_2027)** | **[$9 30d Hosted MCP Solo (1,000 calls)](https://www.creem.io/product/prod_34dKCEf27Tx4xWTisGufUx)** · **[$49 90d Team Pass (5 devs, 15,000 calls)](https://www.creem.io/product/prod_1CENIyBiLdpYRZkObnGTce)** (one-time, zero auto-renew, shared across 5 Track B gateways; excludes `eu-trade-api.tryouraitools.com`) · **[Claim API Key](https://us-compliance-api.tryouraitools.com/claim)**

![Klaviyo Suppress Safety & Tier-Cut CSV Linter](docs/klaviyo-suppress-linter-readme-1200x627.png)

![Klaviyo Bill Cutter & Suppress Safety 30s Demo](media/demo-30s.gif)

> **Install in VS Code (1-click):** [Klaviyo Suppress Safety & Tier-Cut CSV Linter on VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=flyinghippo.klaviyo-suppress-safety-linter) (`ext install flyinghippo.klaviyo-suppress-safety-linter`)

```bash
code --install-extension flyinghippo.klaviyo-suppress-safety-linter
```


Audit Klaviyo active-profile CSV exports locally inside VS Code and Open VSX before running bulk suppressions. Zero data leaves your machine.

## What It Checks Locally ($0)
- **Protects Recent Buyers**: keeps contacts active if they placed an order within 365 days (even without recent email opens).
- **Disposable, Typo, Role & Hard-Bounce Detection**: isolates `mailinator.com`, `gmial.com`, `noreply@`, invalid syntax, and bounced/suppressed flags.
- **Apple MPP Open Review**: flags open-only `icloud.com` / `privaterelay.appleid.com` contacts with 0 clicks/orders so you review before suppressing.
- **Conservative Billing Tier Estimate**: approximates monthly and annual savings against published Klaviyo Email Plan brackets.
- **Safe Suppression CSV & Markdown Report Export**: writes `.klaviyo-suppress-audit/safe-suppress-list.csv` and `tier-savings-report.md`.

> Disclaimer: Not affiliated with or endorsed by Klaviyo. Pricing tiers are conservative approximations; verify current rates and manually downgrade your plan in Klaviyo billing settings after suppressing contacts.

## Companion Web Tool & Optional Hosted Compliance Suite
- Interactive Web Calculator: [Klaviyo Bill Cutter](https://tryouraitools.com/tools/klaviyo-bill-cutter/?utm_source=github&utm_medium=readme&utm_campaign=klaviyo_suppress_2027)
- Optional Hosted MCP API Passes (Creem instant PDF/VAT receipt, zero auto-renew, shared across 5 compliance gateways):
  - **30-Day Solo Pass ($9 one-time, zero auto-renew)**: [Get $9 30d Solo Pass](https://www.creem.io/product/prod_34dKCEf27Tx4xWTisGufUx)
  - **90-Day Team Pass ($49 one-time, up to 5 devs, 15,000 calls, zero auto-renew)**: [Get $49 90d Team Pass](https://www.creem.io/product/prod_1CENIyBiLdpYRZkObnGTce)
  - **Claim Key & mcp.json**: [us-compliance-api.tryouraitools.com/claim](https://us-compliance-api.tryouraitools.com/claim)

## Feedback & Reviews

Found a real issue caught before CI or production? Please [leave a quick review on VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=flyinghippo.klaviyo-suppress-safety-linter&ssr=false#review-details) (or open a GitHub issue) so we can prioritize new checks.
