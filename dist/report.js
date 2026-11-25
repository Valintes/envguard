export function createStyle(color) {
    const wrap = (open, close) => (text) => color ? `\u001b[${open}m${text}\u001b[${close}m` : text;
    return {
        red: wrap(31, 39),
        yellow: wrap(33, 39),
        green: wrap(32, 39),
        dim: wrap(2, 22),
        bold: wrap(1, 22),
    };
}
/** The human-readable report `envguard check` prints. */
export function formatReport(result, schemaLabel, sourceLabels, style) {
    const out = [];
    out.push(`${style.bold('envguard')} ${style.dim('·')} ${schemaLabel} ${style.dim('→')} ${sourceLabels.join(', ')}`, '');
    const ordered = [...result.issues].sort((a, b) => rank(a) - rank(b) || (a.variable ?? '').localeCompare(b.variable ?? ''));
    const nameWidth = Math.max(0, ...ordered.map((issue) => (issue.variable ?? '').length));
    for (const issue of ordered) {
        const icon = issue.severity === 'error' ? style.red('✖') : style.yellow('⚠');
        const name = issue.variable === undefined ? '' : style.bold(issue.variable.padEnd(nameWidth));
        const where = issue.location === undefined
            ? ''
            : style.dim(issue.location.line === undefined
                ? `${issue.location.file} `
                : `${issue.location.file}:${issue.location.line} `);
        const value = issue.value === undefined ? '' : `${JSON.stringify(issue.value)} `;
        out.push(`  ${icon} ${name}${name === '' ? '' : '  '}${where}${value}${issue.message}`);
    }
    if (ordered.length > 0)
        out.push('');
    if (result.errors === 0 && result.warnings === 0) {
        const defaults = result.defaulted.length === 0
            ? ''
            : style.dim(` (default used for ${result.defaulted.join(', ')})`);
        out.push(`  ${style.green('✔')} ${plural(result.checked, 'variable')} checked, all valid${defaults}`);
    }
    else {
        const parts = [
            result.errors > 0 ? style.red(`✖ ${plural(result.errors, 'error')}`) : undefined,
            result.warnings > 0 ? style.yellow(`⚠ ${plural(result.warnings, 'warning')}`) : undefined,
        ].filter((part) => part !== undefined);
        out.push(`  ${parts.join('  ')}  ${style.dim(`· ${plural(result.checked, 'variable')} in the schema`)}`);
    }
    return out.join('\n') + '\n';
}
function rank(issue) {
    if (issue.code === 'schema-syntax')
        return 0;
    if (issue.code === 'env-syntax')
        return 1;
    return issue.severity === 'error' ? 2 : 3;
}
function plural(count, word) {
    return `${count} ${word}${count === 1 ? '' : 's'}`;
}
