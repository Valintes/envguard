export interface RunIo {
    readonly cwd: string;
    readonly env: Readonly<Record<string, string | undefined>>;
    readonly stdout: (text: string) => void;
    readonly stderr: (text: string) => void;
    /** Colour the output (the CLI decides from the terminal, NO_COLOR and FORCE_COLOR). */
    readonly color: boolean;
}
/** Exit codes: 0 all good, 1 problems found, 2 envguard could not run. */
export declare const EXIT: {
    readonly ok: 0;
    readonly problems: 1;
    readonly usage: 2;
};
