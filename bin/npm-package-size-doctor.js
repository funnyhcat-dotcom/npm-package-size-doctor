#!/usr/bin/env node
import { auditPackageSize, formatReport } from '../src/index.js';

const args = process.argv.slice(2);
function help() {
  console.log(`npm-package-size-doctor\n\nAudit npm packages before publish for package size, files allowlists, accidental secrets, test fixtures, coverage, screenshots, source maps, and packed tarball hygiene.\n\nUsage:\n  npm-package-size-doctor <package-dir> [options]\n\nOptions:\n  --profile <basic|strict>       Audit profile (default: basic)\n  --format <text|json|markdown>  Output format (default: text)\n  --fail-on-error                Exit non-zero when errors are found\n  --fail-on-warning              Exit non-zero on warnings or errors\n  -h, --help                     Show help\n\nExample:\n  npm-package-size-doctor . --profile strict --fail-on-warning`);
}
if (args.includes('-h') || args.includes('--help')) { help(); process.exit(0); }
let dir = args[0] || '.';
let profile = 'basic';
let format = 'text';
let failOnError = false;
let failOnWarning = false;
for (let i = args[0] ? 1 : 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--profile') profile = args[++i] || profile;
  else if (a === '--format') format = args[++i] || format;
  else if (a === '--fail-on-error') failOnError = true;
  else if (a === '--fail-on-warning') { failOnWarning = true; failOnError = true; }
  else { console.error(`Unknown option: ${a}`); process.exit(2); }
}
if (!['basic', 'strict'].includes(profile)) { console.error(`Invalid profile: ${profile}`); process.exit(2); }
if (!['text', 'json', 'markdown'].includes(format)) { console.error(`Invalid format: ${format}`); process.exit(2); }
try {
  const report = auditPackageSize(dir, { profile, failOnWarning });
  console.log(formatReport(report, format));
  if ((failOnWarning && (report.errors.length || report.warnings.length)) || (failOnError && report.errors.length)) process.exit(1);
} catch (error) {
  console.error(`npm-package-size-doctor: ${error.message}`);
  process.exit(2);
}
