/** Follow snippets.md in an empty folder, exactly as written, and check the files against each 🛟 branch.
Usage, from the repo: node presenter/check_snippets.ts presenter/snippets.md . /tmp/snippet-check [--live]
--live also runs every ▶️ block on the real model (about 3 minutes, a few cents on Haiku) and saves the output in DIR/.runs */
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [MD, repoArg, D] = process.argv.slice(2);
const REPO = resolve(repoArg), LIVE = process.argv.includes("--live");
const text = readFileSync(MD, "utf8");
const fences = [...text.matchAll(/```(\w*)\n([\s\S]*?)\n```\n/g)].map((m) => ({ start: m.index, end: m.index + m[0].length, lang: m[1], code: m[2] }));
const git = (...a: string[]) => execFileSync("git", ["-C", REPO, ...a], { encoding: "utf8" });
const path = (p: string) => join(D, p);
const codeLines = (s: string) => s.split("\n").filter((l) => l.trim()).map((l) => l.trimEnd()); // blank lines are the presenter's business

/** Run a command, typing each prompt after `you> ` and the answer after `(y/n) `, like a person at the keyboard. */
function sh(cmd: string, prompts: string[], answer: string): Promise<[number, string]> {
  return new Promise((done) => {
    const child = spawn("bash", ["-c", cmd], { cwd: D, env: { ...process.env, HEADLESS: "1" } });
    const queue = [...prompts];
    let out = "", seen = 0;
    const read = (chunk: Buffer) => {
      out += chunk;
      const fresh = out.slice(seen);
      if (fresh.endsWith("you> ") && out.includes("Press Enter")) { seen = out.length; child.stdin.write((queue.shift() ?? "") + "\n"); }
      else if (fresh.endsWith("(y/n) ")) { seen = out.length; child.stdin.write(answer + "\n"); }
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.on("close", (code) => done([code ?? 1, out]));
  });
}

rmSync(D, { recursive: true, force: true });
mkdirSync(join(D, ".runs"), { recursive: true });
for (const f of ["package.json", "package-lock.json"]) writeFileSync(path(f), git("show", `main:${f}`));
symlinkSync(join(REPO, ".env"), path(".env"));
execFileSync("npm", ["ci", "--silent"], { cwd: D, stdio: "inherit" });

const problems: string[] = [];
let checked = 0, prevEnd = 0;
for (let i = 0; i < fences.length; i++) {
  const { start, end, code } = fences[i];
  const before = text.slice(prevEnd, start);
  const head = [...text.slice(0, start).matchAll(/^### (\S+)/gm)].at(-1)?.[1] ?? "setup";
  let m;
  if ((m = before.match(/📄 \*\*`([^`]+)`\*\*, (new file|replace the whole file)\n+$/))) {
    writeFileSync(path(m[1]), code + "\n");
  } else if ((m = before.match(/📄 \*\*`([^`]+)`\*\*, add at the bottom\n+$/))) {
    appendFileSync(path(m[1]), "\n" + code + "\n");
  } else if ((m = before.match(/✏️ \*\*`([^`]+)`\*\*, find this:\n+$/))) {
    const replacement = fences[++i].code, old = readFileSync(path(m[1]), "utf8");
    const count = old.split(code).length - 1;
    if (count !== 1) problems.push(`${head}: the 'find' block occurs ${count} times in ${m[1]}`);
    writeFileSync(path(m[1]), old.replace(code, () => replacement));
  } else if ((m = before.match(/✏️ \*\*`([^`]+)`\*\*, delete this line:\n+$/))) {
    const old = readFileSync(path(m[1]), "utf8"), count = old.split(code + "\n").length - 1;
    if (count !== 1) problems.push(`${head}: the line to delete occurs ${count} times in ${m[1]}`);
    writeFileSync(path(m[1]), old.replace(code + "\n", ""));
  } else if (before.includes("📦 Copy")) {
    execFileSync("bash", ["-c", code.replaceAll("~/agent-workshop-ts", REPO)], { cwd: D });
  } else if (before.includes("🛟 **Lost?** Bring")) {
    const [branch, ...files] = code.split(" archive ")[1].split(" | ")[0].split(/\s+/);
    for (const f of files) {
      const have = existsSync(path(f)) ? readFileSync(path(f), "utf8") : "";
      if (codeLines(git("show", `${branch}:${f}`)).join("\n") !== codeLines(have).join("\n")) problems.push(`${head}: ${f} does not match ${branch}`);
    }
    checked++;
    console.log(`checked ${branch}: ${files.join(", ")}`);
  } else if (before.includes("▶️ Run")) {
    // The typed prompts run until the next heading or 🛟 line; a New chat starts a fresh run.
    const stops = [text.indexOf("\n### ", end), text.indexOf("\n🛟", end)].filter((k) => k >= 0);
    const sectionEnd = stops.length ? Math.min(...stops) : text.length;
    const chats: string[][] = [[]];
    let j = i + 1;
    for (; j < fences.length && fences[j].start < sectionEnd; j++) {
      if (text.slice(fences[j - 1].end, fences[j].start).includes("New chat")) chats.push([]);
      if (fences[j].lang === "text") chats.at(-1)!.push(fences[j].code);
    }
    const answer = text.slice(end, sectionEnd).match(/answer `(\w)`/)?.[1] ?? "y";
    if (LIVE) {
      for (const [n, prompts] of chats.entries()) {
        const t0 = Date.now(), [rc, out] = await sh(code, prompts, answer);
        writeFileSync(join(D, ".runs", `${head}-${n + 1}.txt`), `$ ${code}\nPROMPTS ${JSON.stringify(prompts)}\n${out}`);
        console.log(`ran ${head}.${n + 1} rc=${rc} ${Math.round((Date.now() - t0) / 1000)}s ${code}`);
      }
    }
    i = j - 1;
  }
  prevEnd = fences[i].end;
}

if (checked !== 10) problems.push(`only ${checked} checkpoints were checked`);
console.log(problems.join("\n") || "ALL MATCH");
process.exit(problems.length ? 1 : 0);
