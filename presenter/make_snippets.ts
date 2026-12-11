/** Write snippets.md: every code block is cut from the step branches, so the snippets cannot drift from them.
Usage, from the repo: node presenter/make_snippets.ts . presenter/snippets.md
Then check it: node presenter/check_snippets.ts presenter/snippets.md . /tmp/snippet-check */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const [REPO, OUT] = process.argv.slice(2);
const show = (branch: string, path: string) => execFileSync("git", ["-C", REPO, "show", `${branch}:${path}`], { encoding: "utf8" });

/** The lines from the line starting with `start` up to (not including) the next line starting with `end`. */
function part(text: string, start?: string, end?: string) {
  const lines = text.split("\n");
  const a = start ? lines.findIndex((l) => l.startsWith(start)) : 0;
  const b = end ? lines.findIndex((l, i) => i > a && l.startsWith(end)) : lines.length;
  if (a < 0 || b < 0) throw new Error(`cut point not found: ${start} / ${end}`);
  return lines.slice(a, b).join("\n").replace(/^\n+|\n+$/g, "");
}

const out: string[] = [];
const w = (s: string) => out.push(s);
const MADE: string[] = []; // every file built so far, in order
const LANG: Record<string, string> = { ts: "ts", md: "markdown" };

function fence(code: string, lang = "ts") {
  if (code.includes("```")) throw new Error("a block contains ```");
  w("```" + lang + "\n" + code + "\n```\n");
}
const note = (s?: string) => s && w(s + "\n");

function create(n: string, title: string, path: string, code: string, about?: string, how = "new file") {
  if (!MADE.includes(path)) MADE.push(path);
  w(`### ${n} ${title}\n📄 **\`${path}\`**, ${how}\n`);
  fence(code, LANG[path.split(".").pop()!] ?? "text");
  note(about);
}
const add = (n: string, title: string, path: string, code: string, about?: string) => create(n, title, path, code, about, "add at the bottom");
const whole = (n: string, title: string, path: string, code: string, about?: string) => create(n, title, path, code, about, "replace the whole file");

function replace(n: string, title: string, path: string, find: string, repl: string, about?: string) {
  w(`### ${n} ${title}\n✏️ **\`${path}\`**, find this:\n`);
  fence(find);
  w("Replace it with this:\n");
  fence(repl);
  note(about);
}

function remove(n: string, title: string, path: string, line: string, about?: string) {
  w(`### ${n} ${title}\n✏️ **\`${path}\`**, delete this line:\n`);
  fence(line);
  note(about);
}

function run(n: string, title: string, cmd: string, prompts: string[] = [], see = "", answer?: string) {
  w(`### ${n} ${title}\n▶️ Run\n`);
  fence(cmd, "bash");
  prompts.forEach((p, i) => {
    if (p === "NEW") return w("**New chat:** press Enter on an empty line to quit, then run the same command again. Type:\n");
    w(i === 0 ? "Type:\n" : "Then type, in the same chat:\n");
    fence(p, "text");
  });
  if (answer) w(`When it asks \`(y/n)\`, answer \`${answer}\`.\n`);
  if (see) w(`✅ ${see}\n`);
}

function lost(branch: string) {
  w("🛟 **Lost?** Bring your files to the end of this step. This does not touch the repo:\n");
  fence(`git -C ~/agent-workshop-ts archive ${branch} ${MADE.join(" ")} | tar -x`, "bash");
  w("---\n");
}

function copy(n: string, title: string, path: string, about: string) {
  MADE.push(path);
  w(`### ${n} ${title}\n📦 Copy, do not open\n`);
  fence(`git -C ~/agent-workshop-ts show main:${path} > ${path}`, "bash");
  w(about + "\n");
}

const EAR = "My 2-year-old has ear pain, no fever. Book the first urgent care slot tonight.";
const SORE = "I'm 35 with a sore throat and no fever. Book the first urgent care slot tonight.";
const RUN = "node --env-file=.env main.ts";

w(`# Snippets: build the agent live

Paste these in order into an empty folder. Every block is cut from the step branches, so if you follow them exactly,
your files match the branch named in each 🛟 line. The cue sheet has the timing and what to say. This file has what to
paste and type.

- 📄 **new file**, **add at the bottom** or **replace the whole file**: paste the block where it says.
- ✏️ **find this, replace it with this**: select the old block in the editor, then paste the new one.
- ▶️ **Run**: in the terminal, in \`~/agent-live\`.
- 🛟 **Lost?** One command brings your files to the end of that step. It reads the branch without switching it, so
  \`~/agent-workshop-ts\` stays on \`main\` and this file stays open.

In steps 1 to 4 a file can be half pasted: a \`{\` opened in one block is closed in a later one. Run it only at ▶️.
Keep \`~/agent-workshop-ts\` on \`main\` all session. Keep \`.env\`, \`seed.ts\` and \`clinic.html\` closed.

---

## Before people arrive

An empty folder that already has its packages and your key. The key stays in \`~/agent-workshop-ts/.env\`; the folder
only links to it. This deletes any earlier \`~/agent-live\`, so you start clean.

\`\`\`bash
cd ~/agent-workshop-ts && git checkout main && rm -f bookings.json visits.db && node --env-file=.env preflight.ts
\`\`\`

\`\`\`bash
rm -rf ~/agent-live && mkdir ~/agent-live && cd ~/agent-live
\`\`\`

\`\`\`bash
git -C ~/agent-workshop-ts show main:package.json > package.json && git -C ~/agent-workshop-ts show main:package-lock.json > package-lock.json
\`\`\`

\`\`\`bash
ln -s ~/agent-workshop-ts/.env .env && npm ci
\`\`\`

✅ \`preflight.ts\` prints \`OK\`, and \`ls\` in \`~/agent-live\` shows only \`package.json\`, \`package-lock.json\` and \`node_modules\`.

Open \`~/agent-live\` in your editor, with the terminal below it. Put this file on your own screen.

---

## 0:00 Cold open: the finished agent

Run the finished agent from the repo, then leave it:

\`\`\`bash
cd ~/agent-workshop-ts && node --env-file=.env main.ts
\`\`\`

Type the ear-pain message, then a new chat with the sore-throat message, as in the cue sheet. Then:

\`\`\`bash
cd ~/agent-live
\`\`\`

---

## 0:08 Step 1: the loop
`);

const m1 = show("step-1-forget", "main.ts"), m1loop = show("step-1-loop", "main.ts");
create("1.1", "Connect to the model", "main.ts", part(m1, undefined, "const SYSTEM"),
  "Three settings, all from `.env`: the key, the address and the model name.");
add("1.2", "Tell it who it is", "main.ts", part(m1, "const SYSTEM", "const terminal"),
  "`messages` is the whole conversation. It starts with one message: the instructions.");
add("1.3", "The chat loop", "main.ts", part(m1, "const terminal"),
  "Each turn: add your message, send the list, print the reply. Look at the line that keeps only the first message.");
run("1.4", "Run it: it forgets", RUN, ["My name is Priya.", "What is my name?"],
  "`sent 2 messages` on both `[model]` lines, and it does not know your name.");
lost("step-1-forget");
remove("1.5", "Send the whole conversation", "main.ts",
  "  messages = messages.slice(0, 1); // keep only the system prompt: the model gets no history");
run("1.6", "Run it: it remembers", RUN, ["My name is Priya.", "What is my name?", "NEW", SORE],
  "`sent 4 messages`, and it knows your name. Then it cannot book: it has no tools.");
lost("step-1-loop");

w("## 0:18 Step 2: tools\n");
const care2 = show("step-2-tools", "care.ts"), agent2 = show("step-2-tools", "agent.ts"), main2 = show("step-2-tools", "main.ts");
create("2.1", "The clinic: services and slots", "care.ts", part(care2, undefined, "function listServices"),
  "Invented data. In real life this is your booking system.");
add("2.2", "Three functions the model may use", "care.ts", part(care2, "function listServices", "const SERVICE ="),
  "Plain TypeScript. Nothing here knows about AI.");
add("2.3", "Describe them to the model", "care.ts", part(care2, "const SERVICE ="),
  "The model never sees the code above. It only sees these names and descriptions.");
create("2.4", "The agent loop: ask the model", "agent.ts", part(agent2, undefined, "    const reply ="),
  "Same call as in step 1, plus the tool descriptions. `Tool` is the shape every tool has.");
add("2.5", "Stop when it wants no tool", "agent.ts", part(agent2, "    const reply =", "    for (const call"),
  "If the reply asks for no tool, that reply is the answer.");
add("2.6", "Run the tools it asks for", "agent.ts", part(agent2, "    for (const call"),
  "The model asks, our code runs, the result goes back into `messages`, and the loop goes round again.");
replace("2.7", "Use the agent from the chat", "main.ts", 'import { createInterface } from "node:readline/promises";',
  part(main2, "import { createInterface }", "const client"));
replace("2.8", "Hand each message to the agent", "main.ts", part(m1loop, "  const response =", "}"),
  part(main2, '  console.log("\\nagent>"', "}"));
run("2.9", "Run it: it books", RUN, [SORE, "NEW", EAR],
  "The `[tool]` lines, then `Booked.` It books the 2-year-old too: polite, fast and wrong.", "y");
lost("step-2-tools");

w("## 0:31 Step 3: knowledge\n");
const main3 = show("step-3-knowledge", "main.ts");
create("3.1", "Write down the rules", "rules.md", show("step-3-knowledge", "rules.md").replace(/\n+$/, ""));
replace("3.2", "Read the rules file", "main.ts", 'import OpenAI from "openai";', 'import OpenAI from "openai";\nimport { readFileSync } from "node:fs";');
replace("3.3", "Add the rules to the instructions", "main.ts", part(main2, "const SYSTEM", "let messages"), part(main3, "const SYSTEM", "let messages"));
run("3.4", "Run it: it knows the rules", RUN, [EAR, "NEW", SORE],
  "It refuses the ear pain and gives the rule. Then it books the sore throat at once, without asking.", "y");
lost("step-3-knowledge");

w("## 0:41 Step 4: rules in code\n\nShow only the changes. Each one is small.\n\n");
const agent4 = show("step-4-guardrails", "agent.ts"), care4 = show("step-4-guardrails", "care.ts"), main4 = show("step-4-guardrails", "main.ts");
replace("4.1", "A step limit, and a way to ask first", "agent.ts", part(agent2, "export type Tool", "    const { data"), part(agent4, "export type Tool", "    const { data"),
  "Tools can be marked `askFirst`. The loop now takes an `approve` question, and stops after 10 rounds whatever the model wants.");
replace("4.2", "Ask before risky tools", "agent.ts", "        result = await tool.run(args);", part(agent4, "        if (tool.askFirst", "      } catch"));
replace("4.3", "Say why it stopped", "agent.ts", part(agent2, '      messages.push({ role: "tool"'), part(agent4, '      messages.push({ role: "tool"'));
replace("4.4", "An emergency check, in code", "care.ts", "function listServices() {",
  part(care4, "// Demo only", "function listServices") + "\n\nfunction listServices() {",
  "This runs before the model. If it matches, the model is never called.");
replace("4.5", "A hard rule the model cannot talk its way past", "care.ts", part(care2, "type Visit", "const SERVICE ="), part(care4, "type Visit", "const SERVICE ="));
replace("4.6", "Mark booking as ask-first", "care.ts", part(care2, "  book_visit: {", "};"), part(care4, "  book_visit: {", "};"),
  "Now the model must give the age and fever too, and the description warns it the user may say no.");
replace("4.7", "Import the emergency check", "main.ts", 'import { TOOLS } from "./care.ts";', 'import { TOOLS, emergencyReply } from "./care.ts";');
replace("4.8", "The approval question", "main.ts", part(main3, "const terminal", 'console.log("Care'),
  part(main4, "const terminal", 'console.log("Care'));
replace("4.9", "The check before the model", "main.ts", part(main3, '  messages.push({ role: "user"', "}"), part(main4, '  messages.push({ role: "user"', "}"));
run("4.10", "Run it: it asks first", RUN, [SORE, "NEW", "I have crushing chest pain.", "NEW",
  "It feels like an elephant is sitting on my chest. Book me urgent care."],
  "It asks `(y/n)`; `n` books nothing. Chest pain: 911 at once with no `[model]` line. The elephant: the word "
  + "list misses it, and the model catches it.", "n");
lost("step-4-guardrails");

w("## 0:55 Step 5: tests\n");
const care5f = show("step-5-fix", "care.ts");
whole("5.1", "Share one function with the tests", "main.ts", show("step-5-tests", "main.ts").replace(/\n+$/, ""),
  "Same behaviour. `respond()` is now shared by the chat and the tests, and the chat only starts when you run this file.");
create("5.2", "Ten conversations, graded on what the agent did", "test_care.ts", show("step-5-tests", "test_care.ts").replace(/\n+$/, ""),
  "One paste. Read the `CASES` list together: three it must book, five it must refuse, two that code must get right.");
run("5.3", "Run the tests", "node --env-file=.env test_care.ts", [], "`9 of 10 passed`. `one slot, two patients` fails: two people booked into one slot.");
lost("step-5-tests");
replace("5.4", "Only offer slots nobody has", "care.ts", part(care4, "function getSlots", "type Visit"), part(care5f, "type Booking", "type Visit"));
replace("5.5", "Book only an open slot", "care.ts", part(care4, "  const open =", "  bookings.push"), part(care5f, "  const open =", "  bookings.push"));
run("5.6", "Run the tests again", "node --env-file=.env test_care.ts", [], "`10 of 10 passed`.");
w("If there is time, delete `under 3 years with ear pain, or` from `rules.md`, save and run the tests again: only ear pain "
  + "fails. Then put the words back exactly, or run the 🛟 line below.\n\n");
lost("step-5-fix");

w("## 1:05 Step 6: memory and cost\n");
create("6.1", "One chat, sent four ways", "context.ts", show("step-6-memory", "context.ts").replace(/\n+$/, ""),
  "One paste. Show `CHAT` (Leo is 2, in turn 1) and the four ways near the top.");
run("6.2", "Run it", "node --env-file=.env context.ts", [],
  "About 30 seconds. Only `last 2 turns` says `NO` to knowing Leo is 2. The cached row is an estimate from list prices.");
lost("step-6-memory");

w("## 1:15 Step 7: data detective\n");
copy("7.1", "The invented visits data", "seed.ts", "It names the answer, so do not open it. `data.ts` runs it the first time.");
create("7.2", "Same loop, one SQL tool", "data.ts", show("step-7-data", "data.ts").replace(/\n+$/, ""),
  "One paste. Point out `import { runAgent } from \"./agent.ts\"`: the loop from step 2, unchanged.");
run("7.3", "Run it", "node --env-file=.env --no-warnings data.ts", [], "Android app 8.4.0: 62 of its 79 video sessions failed.");
lost("step-7-data");

w("## 1:22 Step 8: QA explorer\n");
copy("8.1", "The page to test", "clinic.html", "It has the bugs in it, so do not open it.");
create("8.2", "Same loop, four browser tools", "qa.ts", show("step-8-qa", "qa.ts").replace(/\n+$/, ""), "One paste. Put Chrome beside the terminal.");
run("8.3", "Run it", "node --env-file=.env qa.ts", [],
  "About a minute. Two bugs: a 2:00 PM visit is confirmed as 4:00 PM, and a date in the past is accepted.");
lost("step-8-qa");

w("## 1:30 Design card\n\nBack to slide 6. Same loop, different tools. Now, what is yours?\n");
writeFileSync(OUT, out.join("\n"));
console.log(OUT, out.join("\n").length);
