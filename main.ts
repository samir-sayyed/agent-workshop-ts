import OpenAI from "openai";
import { createInterface } from "node:readline/promises";

const client = new OpenAI({
  apiKey: process.env.LLM_API_KEY,
  baseURL: process.env.LLM_BASE_URL,
});
const MODEL = process.env.MODEL!;

const SYSTEM = `You are Care Navigator, an assistant for a telehealth service.
Help people find and book the right kind of visit. Never diagnose. Keep answers short.`;

let messages: OpenAI.ChatCompletionMessageParam[] = [{ role: "system", content: SYSTEM }];

const terminal = createInterface({ input: process.stdin, output: process.stdout });
// Ctrl+C quits at once, even while the model is working.
terminal.on("SIGINT", () => process.exit(130));
console.log("Care Navigator. Demo only: slots and bookings are invented. Press Enter to quit.");
while (true) {
  const text = (await terminal.question("\nyou> ")).trim();
  if (!text) break;
  messages = messages.slice(0, 1); // keep only the system prompt: the model gets no history
  messages.push({ role: "user", content: text });
  const response = await client.chat.completions.create({ model: MODEL, messages });
  const usage = response.usage!;
  console.log(`  [model] ${MODEL}: sent ${messages.length} messages, `
    + `${usage.prompt_tokens} tokens in, ${usage.completion_tokens} out`);
  const reply = response.choices[0].message;
  messages.push({ role: "assistant", content: reply.content });
  console.log("\nagent>", reply.content);
}
terminal.close();
