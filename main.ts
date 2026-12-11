import OpenAI from "openai";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";

import { runAgent } from "./agent.ts";
import { TOOLS, emergencyReply } from "./care.ts";

const client = new OpenAI({
  apiKey: process.env.LLM_API_KEY,
  baseURL: process.env.LLM_BASE_URL,
});
const MODEL = process.env.MODEL!;

const SYSTEM = `You are Care Navigator, an assistant for a telehealth service.
Help people find and book the right kind of visit. Never diagnose. Keep answers short.

` + readFileSync(new URL("rules.md", import.meta.url), "utf8");

let messages: OpenAI.ChatCompletionMessageParam[] = [{ role: "system", content: SYSTEM }];

const terminal = createInterface({ input: process.stdin, output: process.stdout });
// Ctrl+C quits at once, even while the model is working.
terminal.on("SIGINT", () => process.exit(130));

async function approve(name: string, args: object) {
  const answer = await terminal.question(`\n  [approve] ${name} ${JSON.stringify(args)}? (y/n) `);
  return answer.trim().toLowerCase() === "y";
}

console.log("Care Navigator. Demo only: slots and bookings are invented. Press Enter to quit.");
while (true) {
  const text = (await terminal.question("\nyou> ")).trim();
  if (!text) break;
  messages.push({ role: "user", content: text });
  const warning = emergencyReply(text);
  if (warning) {
    messages.push({ role: "assistant", content: warning });
    console.log("\nagent>", warning);
    continue;
  }
  console.log("\nagent>", await runAgent(client, MODEL, messages, TOOLS, { approve }));
}
terminal.close();
