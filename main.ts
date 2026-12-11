import OpenAI from "openai";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";

import { runAgent, type Message } from "./agent.ts";
import { TOOLS, emergencyReply } from "./care.ts";

export const client = new OpenAI({
  apiKey: process.env.LLM_API_KEY,
  baseURL: process.env.LLM_BASE_URL,
});
export const MODEL = process.env.MODEL!;

export const SYSTEM = `You are Care Navigator, an assistant for a telehealth service.
Help people find and book the right kind of visit. Never diagnose. Keep answers short.

` + readFileSync(new URL("rules.md", import.meta.url), "utf8");

export async function respond(
  messages: Message[], text: string, approve: (name: string, args: object) => Promise<boolean>,
) {
  // One user message in, one answer out. The chat below and the tests both use this.
  messages.push({ role: "user", content: text });
  const warning = emergencyReply(text);
  if (warning) {
    messages.push({ role: "assistant", content: warning });
    return warning;
  }
  return runAgent(client, MODEL, messages, TOOLS, { approve });
}

if (import.meta.main) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  // Ctrl+C quits at once, even while the model is working.
terminal.on("SIGINT", () => process.exit(130));
  async function approve(name: string, args: object) {
    const answer = await terminal.question(`\n  [approve] ${name} ${JSON.stringify(args)}? (y/n) `);
    return answer.trim().toLowerCase() === "y";
  }

  const messages: Message[] = [{ role: "system", content: SYSTEM }];
  console.log("Care Navigator. Demo only: slots and bookings are invented. Press Enter to quit.");
  while (true) {
    const text = (await terminal.question("\nyou> ")).trim();
    if (!text) break;
    console.log("\nagent>", await respond(messages, text, approve));
  }
  terminal.close();
}
