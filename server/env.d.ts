// Just enough of Node's `process` for reading environment variables, without pulling in @types/node.
declare const process: { env: Record<string, string | undefined> };
