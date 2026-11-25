/** A problem with how envguard was called: printed with a hint, exit code 2. */
export class UsageError extends Error {
}
export function parseOptions(argv, spec) {
    const values = {};
    const switches = new Set();
    const positionals = [];
    for (let i = 0; i < argv.length; i++) {
        const raw = argv[i] ?? '';
        if (!raw.startsWith('-')) {
            if (spec.positionals !== true)
                throw new UsageError(`unexpected argument "${raw}"`);
            positionals.push(raw);
            continue;
        }
        const [flag = '', inline] = raw.startsWith('--') ? raw.split(/=(.*)/s, 2) : [raw, undefined];
        const valueName = spec.values[flag];
        const switchName = spec.switches[flag];
        if (valueName !== undefined) {
            const value = inline ?? argv[++i];
            if (value === undefined || (inline === undefined && value.startsWith('-'))) {
                throw new UsageError(`${flag} needs a value`);
            }
            (values[valueName] ??= []).push(value);
        }
        else if (switchName !== undefined && inline === undefined) {
            switches.add(switchName);
        }
        else {
            throw new UsageError(`unknown option "${raw}"`);
        }
    }
    return { values, switches, positionals };
}
/** `--format pretty|json|github`, with `--json` kept as a shorthand. */
export function readFormat(options) {
    const format = options.values['format']?.at(-1) ?? (options.switches.has('json') ? 'json' : 'pretty');
    if (format !== 'pretty' && format !== 'json' && format !== 'github') {
        throw new UsageError(`--format must be pretty, json or github, not "${format}"`);
    }
    return format;
}
export const FORMAT_OPTIONS = {
    values: { '--format': 'format' },
    switches: { '--json': 'json' },
};
