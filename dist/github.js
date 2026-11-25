/**
 * GitHub Actions workflow commands. A line such as `::error file=.env,line=3::message` makes
 * GitHub show the message on that line of the pull request's diff, with no token needed.
 */
import { isAbsolute, relative, resolve } from 'node:path';
/**
 * GitHub places an annotation by its path from the repository root, while envguard names files
 * relative to the folder it runs in. Inside Actions (GITHUB_WORKSPACE set), convert one to the other.
 */
export function repoPath(file, cwd, env) {
    const workspace = env['GITHUB_WORKSPACE'];
    if (workspace === undefined || workspace === '')
        return file;
    const path = relative(workspace, resolve(cwd, file));
    return path.startsWith('..') || isAbsolute(path) ? file : path.replace(/\\/g, '/');
}
export function annotation(level, message, location, title = 'envguard') {
    const properties = [`title=${escapeProperty(title)}`];
    if (location !== undefined) {
        properties.unshift(`file=${escapeProperty(location.file.replace(/\\/g, '/'))}`);
        if (location.line !== undefined && location.line > 0) {
            properties.splice(1, 0, `line=${location.line}`);
        }
    }
    return `::${level} ${properties.join(',')}::${escapeData(message)}`;
}
function escapeData(text) {
    return text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}
function escapeProperty(text) {
    return escapeData(text).replace(/:/g, '%3A').replace(/,/g, '%2C');
}
