#!/usr/bin/env node
import { run } from './run.js';
function wantsColor() {
    if (process.env['NO_COLOR'] !== undefined && process.env['NO_COLOR'] !== '')
        return false;
    if (process.env['FORCE_COLOR'] !== undefined && process.env['FORCE_COLOR'] !== '0')
        return true;
    return process.stdout.isTTY === true;
}
process.exitCode = run(process.argv.slice(2), {
    cwd: process.cwd(),
    env: process.env,
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
    color: wantsColor(),
});
