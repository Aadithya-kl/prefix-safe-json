import { readFileSync, writeFileSync } from "node:fs";

// Compile the exact first-use snippet shipped in the installed tarball.
const readme = readFileSync(new URL("../README.md", import.meta.resolve("prefix-safe-json")), "utf8");
// Newer READMEs put it under the AI SDK quick start; older ones under "## Safe execution example".
const section = readme.split("### Vercel AI SDK (`streamText`)")[1] ?? readme.split("## Safe execution example")[1];
const block = section?.match(/```javascript\r?\n([\s\S]*?)\r?\n```/)?.[1];
if (!block) throw new Error("Installed package README has no AI SDK quick-start example");
writeFileSync(new URL("readme-check.mts", import.meta.url),
  'declare const model: import("ai").LanguageModel;\ndeclare const prompt: string;\n' + block);
