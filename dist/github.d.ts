/**
 * GitHub Actions workflow commands. A line such as `::error file=.env,line=3::message` makes
 * GitHub show the message on that line of the pull request's diff, with no token needed.
 */
/**
 * GitHub places an annotation by its path from the repository root, while envguard names files
 * relative to the folder it runs in. Inside Actions (GITHUB_WORKSPACE set), convert one to the other.
 */
export declare function repoPath(file: string, cwd: string, env: Readonly<Record<string, string | undefined>>): string;
export interface AnnotationLocation {
    readonly file: string;
    readonly line?: number;
}
export declare function annotation(level: 'error' | 'warning' | 'notice', message: string, location?: AnnotationLocation, title?: string): string;
