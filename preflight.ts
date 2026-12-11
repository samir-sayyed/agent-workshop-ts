/** Run before the session: node --env-file=.env preflight.ts [model ...]
Proves the key, the model and tool calling all work. Costs a few hundred tokens per model. */
import OpenAI from "openai";

import { runAgent, type Tool } from "./agent.ts";

const client = new OpenAI({ apiKey: process.env.LLM_API_KEY, baseURL: process.env.LLM_BASE_URL });
const TOOLS: Record<string, Tool> = { get_secret: { run: () => "mango-42", schema: {
  description: "Returns the secret word.", parameters: { type: "object", properties: {} } } } };

let failed = false;
for (const model of process.argv.length > 2 ? process.argv.slice(2) : [process.env.MODEL!]) {
  let answer;
  try {
    const question = { role: "user" as const, content: "Use the tool to get the secret word, then tell me what it is." };
    answer = (await runAgent(client, model, [question], TOOLS)) ?? "";
  } catch (e) {
    answer = String(e);
  }
  const ok = answer.includes("mango-42");
  failed ||= !ok;
  console.log(ok ? "OK    " : "FAILED", model, ok ? "" : answer);
}
process.exit(failed ? 1 : 0);
