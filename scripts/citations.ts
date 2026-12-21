// `pnpm citations [n …]` checks the citations of the open issues, or of the issues it names
// (`docs/spec/README.md`, Citations from outside the spec), through `gh api`.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { citationProblems } from "./lib/citations";
import { repoFiles } from "./lib/files";
import { readCitable } from "./lib/references";

type Issue = { number: number; title: string; body: string | null; pull_request?: unknown };

const root = fileURLToPath(new URL("..", import.meta.url));
const numbers = process.argv.slice(2);
if (numbers.some((n) => !/^\d+$/.test(n))) {
  console.error("usage: pnpm citations [n …]");
  process.exit(2);
}

function gh(path: string): unknown {
  try {
    return JSON.parse(
      execFileSync("gh", ["api", path], { cwd: root, encoding: "utf8", stdio: "pipe" }),
    );
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr?.trim() ?? "";
    console.error(`citations: gh api ${path} failed: ${stderr}`);
    process.exit(2);
  }
}
const remote = execFileSync("git", ["remote", "get-url", "origin"], {
  cwd: root,
  encoding: "utf8",
});
const repository = /github\.com[/:]([^/\s]+\/[^/\s]+?)(?:\.git)?\s*$/.exec(remote)?.[1];
if (repository === undefined) {
  console.error(`citations: origin is not a GitHub repository: ${remote.trim()}`);
  process.exit(2);
}

/** The open issues, a page of 100 at a time, without the pull requests the endpoint also lists. */
function openIssues(): Issue[] {
  const issues: Issue[] = [];
  for (let page = 1; ; page += 1) {
    const batch = gh(`repos/${repository}/issues?state=open&per_page=100&page=${page}`) as Issue[];
    issues.push(...batch.filter((issue) => issue.pull_request === undefined));
    if (batch.length < 100) return issues;
  }
}

const issues =
  numbers.length > 0
    ? numbers.map((n) => gh(`repos/${repository}/issues/${n}`) as Issue)
    : openIssues();
const citable = readCitable({ root, files: repoFiles(root) });
let failed = 0;
for (const issue of issues) {
  const problems = citationProblems(issue.body ?? "", citable);
  if (problems.length === 0) continue;
  failed += 1;
  console.log(`FAIL #${issue.number} ${issue.title}`);
  for (const problem of problems) console.log(`     ${problem}`);
}
console.log(`citations: ${issues.length - failed}/${issues.length} issues ok`);
process.exit(failed > 0 ? 1 : 0);
