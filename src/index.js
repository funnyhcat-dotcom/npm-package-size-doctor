import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_IGNORE_DIRS = new Set(['.git', 'node_modules', '.next', 'dist-cache', '.cache']);
const DANGEROUS_FILE_RE = /(^|\/)(\.env($|\.)|id_rsa|id_dsa|id_ed25519|\.npmrc|\.pypirc|credentials|secret|secrets|private-key|private_key|service-account).*$/i;
const NOISY_PATH_RE = /(^|\/)(coverage|\.nyc_output|screenshots|videos|playwright-report|cypress\/videos|cypress\/screenshots|__snapshots__|fixtures|test|tests|spec|docs\/drafts)(\/|$)/i;
const LARGE_MEDIA_RE = /\.(png|jpe?g|gif|webp|mp4|mov|avi|zip|tar|gz|tgz|pdf|psd|sketch)$/i;
const SOURCE_MAP_RE = /\.map$/i;

function safeRead(file) { try { return fs.readFileSync(file, 'utf8'); } catch { return ''; } }
function safeJson(file) { try { return JSON.parse(safeRead(file)); } catch { return null; } }
function rel(root, file) { return path.relative(root, file).replaceAll(path.sep, '/'); }

export function walkFiles(root, limit = 2500) {
  const out = [];
  const stack = [root];
  while (stack.length && out.length < limit) {
    const current = stack.pop();
    let entries = [];
    try { entries = fs.readdirSync(current, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!DEFAULT_IGNORE_DIRS.has(entry.name)) stack.push(full);
      } else if (entry.isFile()) {
        let size = 0;
        try { size = fs.statSync(full).size; } catch {}
        out.push({ path: full, size });
      }
    }
  }
  return out;
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function isProbablyIncludedByFiles(relPath, filesField) {
  if (!Array.isArray(filesField) || filesField.length === 0) return true;
  const always = ['package.json', 'README.md', 'LICENSE', 'LICENCE', 'CHANGELOG.md'];
  if (always.some(x => relPath.toLowerCase() === x.toLowerCase())) return true;
  return filesField.some(pattern => {
    const normalized = String(pattern).replace(/^\.\//, '').replace(/\/$/, '');
    return relPath === normalized || relPath.startsWith(normalized + '/') || relPath.startsWith(normalized.replace(/\*.*$/, ''));
  });
}

export function auditPackageSize(rootDir, options = {}) {
  const profile = options.profile || 'basic';
  const root = path.resolve(rootDir || '.');
  const errors = [];
  const warnings = [];
  const notes = [];
  if (!fs.existsSync(root)) {
    return { ok: false, profile, grade: 'F', score: 0, totalSize: 0, totalSizeHuman: '0 B', publishSize: 0, publishSizeHuman: '0 B', fileCount: 0, publishFileCount: 0, largestFiles: [], errors: ['Target directory does not exist.'], warnings, notes };
  }

  const pkg = safeJson(path.join(root, 'package.json'));
  if (!pkg) errors.push('Missing or invalid package.json.');

  const files = walkFiles(root);
  const filesField = pkg?.files;
  const publishFiles = files.filter(f => isProbablyIncludedByFiles(rel(root, f.path), filesField));
  const totalSize = files.reduce((sum, f) => sum + f.size, 0);
  const publishSize = publishFiles.reduce((sum, f) => sum + f.size, 0);
  const largestFiles = [...publishFiles].sort((a, b) => b.size - a.size).slice(0, 8).map(f => ({ path: rel(root, f.path), size: f.size, sizeHuman: formatBytes(f.size) }));
  const publishRel = publishFiles.map(f => rel(root, f.path));

  const maxSize = profile === 'strict' ? 512 * 1024 : 1024 * 1024;
  const maxFiles = profile === 'strict' ? 80 : 160;

  if (pkg?.private === true) warnings.push('package.json has private=true; this may be intentional, but it will block npm publish.');
  if (!Array.isArray(filesField) || filesField.length === 0) warnings.push('package.json has no files allowlist. Add a small files array to avoid publishing tests, fixtures, coverage, and local junk.');
  if (pkg && !pkg.main && !pkg.exports && !pkg.bin) warnings.push('Package has no main, exports, or bin entry; users may not know how to import or run it.');
  if (pkg && pkg.main && !fs.existsSync(path.join(root, pkg.main))) errors.push(`main points to a missing file: ${pkg.main}`);
  if (pkg?.bin) {
    const bins = typeof pkg.bin === 'string' ? [pkg.bin] : Object.values(pkg.bin);
    for (const bin of bins) if (!fs.existsSync(path.join(root, bin))) errors.push(`bin points to a missing file: ${bin}`);
  }

  const dangerous = publishRel.filter(f => DANGEROUS_FILE_RE.test(f));
  if (dangerous.length) errors.push(`Potential secret/private config files would be published: ${dangerous.slice(0, 5).join(', ')}`);
  const noisy = publishRel.filter(f => NOISY_PATH_RE.test(f));
  if (noisy.length) warnings.push(`Test/coverage/fixture/report files appear publishable: ${noisy.slice(0, 8).join(', ')}`);
  const maps = publishRel.filter(f => SOURCE_MAP_RE.test(f));
  if (maps.length) warnings.push(`Source maps appear publishable; verify they do not expose private source: ${maps.slice(0, 5).join(', ')}`);
  const media = publishFiles.filter(f => LARGE_MEDIA_RE.test(rel(root, f.path)) && f.size > 50 * 1024).map(f => rel(root, f.path));
  if (media.length) warnings.push(`Large media/archive files appear publishable: ${media.slice(0, 6).join(', ')}`);
  const huge = publishFiles.filter(f => f.size > 250 * 1024).map(f => `${rel(root, f.path)} (${formatBytes(f.size)})`);
  if (huge.length) warnings.push(`Large individual files detected: ${huge.slice(0, 6).join(', ')}`);
  if (publishSize > maxSize) warnings.push(`Estimated publish size ${formatBytes(publishSize)} exceeds ${formatBytes(maxSize)} ${profile} budget.`);
  if (publishFiles.length > maxFiles) warnings.push(`Estimated publish file count ${publishFiles.length} exceeds ${maxFiles} ${profile} budget.`);

  const npmignore = safeRead(path.join(root, '.npmignore'));
  const gitignore = safeRead(path.join(root, '.gitignore'));
  if (!Array.isArray(filesField) && !npmignore) notes.push('No .npmignore found. npm falls back to .gitignore, which is easy to misunderstand.');
  if (/\.env|coverage|screenshots|videos|playwright-report|\.nyc_output/i.test(npmignore + '\n' + gitignore) === false) notes.push('Ignore files do not mention common publish junk such as .env, coverage, screenshots, or reports.');

  const corpus = files.filter(f => /\.(md|json|ya?ml|js|mjs|cjs|ts|tsx)$/i.test(f.path) && f.size < 200000).map(f => safeRead(f.path)).join('\n');
  if (/\b(NPM_TOKEN|GH_TOKEN|api[_-]?key|secret|password)\s*[:=]\s*['"]?[A-Za-z0-9_\-]{8,}/i.test(corpus)) errors.push('A secret-like token appears in publishable text files.');
  if (/todo|tbd|fixme|placeholder|coming soon|\?\?\?/i.test(safeRead(path.join(root, 'README.md')))) warnings.push('README contains placeholder text.');

  if (profile === 'strict') {
    if (!pkg?.sideEffects && !pkg?.type) notes.push('Consider documenting module type or sideEffects for bundlers.');
    if (!safeRead(path.join(root, 'README.md'))) warnings.push('Strict profile expects a README to be included in the package.');
    if (!files.some(f => /^licen[cs]e/i.test(rel(root, f.path)))) warnings.push('Strict profile expects a LICENSE file.');
    if (!pkg?.engines?.node) warnings.push('Strict profile expects engines.node so users know the supported runtime.');
  }

  const score = Math.max(0, Math.min(100, 100 - errors.length * 20 - warnings.length * 6));
  const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F';
  return { ok: errors.length === 0 && (!options.failOnWarning || warnings.length === 0), profile, grade, score, totalSize, totalSizeHuman: formatBytes(totalSize), publishSize, publishSizeHuman: formatBytes(publishSize), fileCount: files.length, publishFileCount: publishFiles.length, largestFiles, errors, warnings, notes };
}

export function formatReport(report, format = 'text') {
  if (format === 'json') return JSON.stringify(report, null, 2);
  if (format === 'markdown') return [
    '# NPM Package Size Doctor Report', '',
    `**Grade:** ${report.grade} (${report.score}/100)`,
    `**Estimated publish size:** ${report.publishSizeHuman}`,
    `**Estimated publish files:** ${report.publishFileCount}`, '',
    '## Largest publishable files', ...(report.largestFiles.length ? report.largestFiles.map(f => `- ${f.path} — ${f.sizeHuman}`) : ['None']), '',
    '## Errors', ...(report.errors.length ? report.errors : ['None']).map(x => `- ${x}`), '',
    '## Warnings', ...(report.warnings.length ? report.warnings : ['None']).map(x => `- ${x}`), '',
    '## Notes', ...(report.notes.length ? report.notes : ['None']).map(x => `- ${x}`)
  ].join('\n');
  return [
    `NPM Package Size Doctor: ${report.errors.length ? 'needs work' : 'ok'}`,
    `Profile: ${report.profile}`,
    `Grade: ${report.grade}`,
    `Score: ${report.score}/100`,
    `Estimated publish size: ${report.publishSizeHuman}`,
    `Estimated publish files: ${report.publishFileCount}`,
    'Largest publishable files:',
    ...(report.largestFiles.length ? report.largestFiles.map(f => `  • ${f.path} (${f.sizeHuman})`) : ['  • none']),
    `Errors: ${report.errors.length}`,
    ...report.errors.map(x => `  ✖ ${x}`),
    `Warnings: ${report.warnings.length}`,
    ...report.warnings.map(x => `  ⚠ ${x}`),
    ...report.notes.map(x => `  ℹ ${x}`)
  ].join('\n');
}
