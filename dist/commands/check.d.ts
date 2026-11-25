import { type RunIo } from '../io.js';
import { type Schema } from '../schema.js';
export declare function runCheck(argv: readonly string[], io: RunIo, color: boolean): number;
export declare function readSchema(schemaPath: string, cwd: string): Schema;
