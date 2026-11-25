import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { annotation, repoPath } from '../github.js';
import { EXIT } from '../io.js';
import { FORMAT_OPTIONS, parseOptions, readFormat, UsageError } from '../options.js';
import { createStyle } from '../report.js';
import { isEnvFile, isRealEnvFile, scanEnvText } from '../scan.js';
export function runScan(argv, io, color) {
    const options = parseOptions(argv, {
        values: { ...FORMAT_OPTIONS.values },
        switches: { '--strict': 'strict', ...FORMAT_OPTIONS.switches },
        positionals: true,
    });
    const format = readFormat(options);
    const style = createStyle(color && format === 'pretty');
    const tracked = gitTrackedFiles(io.cwd);
    let files;
    if (options.positionals.length > 0) {
        files = [...options.positionals];
        for (const file of files) {
            const path = resolve(io.cwd, file);
            if (!existsSync(path) || !statSync(path).isFile())
                throw new UsageError(`cannot find ${file}`);
        }
    }
    else {
        // Every env file Git tracks under here, plus any in this folder that are not tracked yet.
        const local = readdirSync(io.cwd).filter((name) => isEnvFile(name) && !isRealEnvFile(name) && statSync(resolve(io.cwd, name)).isFile());
        files = [...new Set([...(tracked ?? []).filter(isEnvFile), ...local])].sort();
    }
    const findings = [];
    for (const file of files) {
        const label = file.replace(/\\/g, '/');
        if (tracked?.includes(label) === true && isRealEnvFile(label)) {
            findings.push({
                severity: 'error',
                rule: 'committed-env-file',
                file: label,
                message: 'is committed to Git: add it to .gitignore, remove it from the repository and rotate its secrets',
            });
        }
        findings.push(...scanEnvText(label, readFileSync(resolve(io.cwd, file), 'utf8')));
    }
    const strict = options.switches.has('strict');
    const errors = findings.filter((finding) => finding.severity === 'error' || strict).length;
    const warnings = findings.length - errors;
    if (format === 'json') {
        io.stdout(JSON.stringify({ ok: errors === 0, files, findings, errors, warnings }, null, 2) + '\n');
        return errors === 0 ? EXIT.ok : EXIT.problems;
    }
    if (format === 'github') {
        for (const finding of findings) {
            const level = finding.severity === 'error' || strict ? 'error' : 'warning';
            const message = `${finding.variable === undefined ? '' : `${finding.variable} `}${finding.message}${finding.preview === undefined ? '' : ` (${finding.preview})`}`;
            io.stdout(annotation(level, message, {
                file: repoPath(finding.file, io.cwd, io.env),
                ...(finding.line === undefined ? {} : { line: finding.line }),
            }) + '\n');
        }
    }
    const out = [
        `${style.bold('envguard scan')} ${style.dim('·')} ${files.length} ${files.length === 1 ? 'file' : 'files'}${tracked === undefined ? style.dim(' (not a Git repository)') : ''}`,
        '',
    ];
    const whereWidth = Math.max(0, ...findings.map((f) => where(f).length));
    const nameWidth = Math.max(0, ...findings.map((f) => (f.variable ?? '').length));
    for (const finding of findings) {
        const isError = finding.severity === 'error' || strict;
        const icon = isError ? style.red('✖') : style.yellow('⚠');
        const name = finding.variable === undefined ? '' : `${style.bold(finding.variable.padEnd(nameWidth))}  `;
        const shown = finding.preview === undefined ? '' : style.dim(` (${finding.preview})`);
        out.push(`  ${icon} ${style.dim(where(finding).padEnd(whereWidth))}  ${name}${finding.message}${shown}`);
    }
    if (findings.length > 0)
        out.push('');
    if (findings.length === 0) {
        out.push(`  ${style.green('✔')} no secrets found`);
    }
    else {
        const parts = [
            errors > 0 ? style.red(`✖ ${errors} ${errors === 1 ? 'problem' : 'problems'}`) : undefined,
            warnings > 0 ? style.yellow(`⚠ ${warnings} ${warnings === 1 ? 'warning' : 'warnings'}`) : undefined,
        ].filter((part) => part !== undefined);
        out.push(`  ${parts.join('  ')}`);
    }
    io.stdout(out.join('\n') + '\n');
    return errors === 0 ? EXIT.ok : EXIT.problems;
}
function where(finding) {
    return finding.line === undefined ? finding.file : `${finding.file}:${finding.line}`;
}
/** Files Git tracks under `cwd`, relative to it; undefined outside a Git repository. */
function gitTrackedFiles(cwd) {
    try {
        const output = execFileSync('git', ['ls-files', '-z'], {
            cwd,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        });
        return output
            .split('\0')
            .filter((file) => file !== '')
            .map((file) => relative(cwd, resolve(cwd, file)).replace(/\\/g, '/'));
    }
    catch {
        return undefined;
    }
}
