// Luna ships TypeScript sources with type errors of their own, so only this repository's files count.
import { spawnSync } from "node:child_process";

const { stdout, stderr, error, status } = spawnSync("pnpm exec tsc --noEmit --pretty false", { shell: true, encoding: "utf8" });
if (error) throw error;
if (status !== 0 && !stdout.includes("error TS")) throw new Error(stderr || stdout);
const own = stdout.split("\n").filter((line) => /^(plugins|shared)\//.test(line));
console.log(own.join("\n") || "No type errors");
process.exitCode = own.length > 0 ? 1 : 0;
