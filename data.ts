/** Data detective: node --env-file=.env data.ts
Same agent.ts as Care Navigator. Only the prompt and the tools are new. */
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

import { runAgent, type Message, type Tool } from "./agent.ts";
import { DB, seed } from "./seed.ts";

const SYSTEM = `You are a data detective. Find the cause, not just the symptom.
The database is SQLite. Read sqlite_master first to learn the tables.
Break the problem down until one group explains it, then check that the other groups look normal.
Copy numbers exactly from the query results.
Finish with exactly four lines: Cause, Proof, Ruled out, Not known. Use at most 25 words per line,
and only the two or three numbers that matter. People will read this on a projector.`;

const QUESTION = "Completed visits dropped on Tuesday 2026-12-01. Find out why and show your evidence.";

export function runSql({ query }: { query: string }) {
  // Read-only mode stops writes and ATTACH, but VACUUM INTO can still create a file. So only reading queries get through.
  if (!/^\s*(select|with)\b/i.test(query)) throw new Error("Only SELECT queries are allowed.");
  const db = new DatabaseSync(DB, { readOnly: true });
  try {
    const rows = [];
    for (const row of db.prepare(query).iterate()) { // ponytail: no time limit here; a slow query needs Ctrl+C
      if (rows.push(row) === 50) break;
    }
    return rows;
  } finally {
    db.close();
  }
}

export const TOOLS: Record<string, Tool> = {
  run_sql: {
    run: runSql,
    schema: {
      description: "Run one SQLite SELECT query. Returns at most 50 rows, so aggregate.",
      parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
    },
  },
};

if (import.meta.main) {
  const { MODEL, client } = await import("./main.ts");
  if (!existsSync(DB)) seed();
  const question = process.argv.slice(2).join(" ") || QUESTION;
  console.log("\nyou>", question);
  const messages: Message[] = [{ role: "system", content: SYSTEM }, { role: "user", content: question }];
  console.log("\nagent>", await runAgent(client, MODEL, messages, TOOLS));
}
