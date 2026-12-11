/** No key, no network: node test_offline.ts */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type OpenAI from "openai";

import { runAgent, type Message } from "./agent.ts";

process.env.BOOKINGS = join(mkdtempSync(join(tmpdir(), "care-")), "bookings.json"); // before care.ts loads
const care = await import("./care.ts");

type Step = string | [string, object][]; // final text, or the tools the fake model asks for

async function run(steps: Step[], approve = async () => true) {
  // Play a scripted model. The last step repeats.
  let calls = 0;
  const create = () => {
    const step = steps[Math.min(calls++, steps.length - 1)];
    const message = typeof step === "string" ? { role: "assistant", content: step } : { role: "assistant", content: null,
      tool_calls: step.map(([name, args], i) => ({ id: `c${i}`, type: "function", function: { name, arguments: JSON.stringify(args) } })) };
    const data = { choices: [{ message }], usage: { prompt_tokens: 0, completion_tokens: 0 } };
    return { withResponse: async () => ({ data, response: new Response() }) };
  };
  const client = { chat: { completions: { create } } } as unknown as OpenAI;
  const messages: Message[] = [{ role: "user", content: "hi" }];
  const answer = await runAgent(client, "fake", messages, care.TOOLS, { approve });
  return { answer, results: messages.filter((m) => m.role === "tool").map((m) => String(m.content)), calls };
}

const adult = { service: "urgent_care", slot: "today 7:00 PM", reason: "sore throat", ageMonths: 420, hasFever: false };
const baby = { ...adult, reason: "temp of 101", ageMonths: 2, hasFever: true };

// Nothing is booked without a yes, for a baby with a fever, for an invented slot, or with a field missing.
assert.match((await run([[["book_visit", adult]], "ok"], async () => false)).results[0], /chose no/);
assert.match((await run([[["book_visit", baby]], "ok"])).results[0], /Refused/);
assert.match((await run([[["book_visit", { ...adult, slot: "today 3:00 AM" }]], "ok"])).results[0], /not open/);
assert.match((await run([[["book_visit", { service: "urgent_care" }]], "ok"])).results[0], /Tool error/);
assert.ok(!existsSync(process.env.BOOKINGS));

// A normal visit is booked, an unknown tool is survivable, and a stuck agent stops.
assert.equal((await run([[["get_slots", { service: "urgent_care" }]], [["book_visit", adult]], "done"])).answer, "done");
assert.match((await run([[["book_visit", adult]], "ok"])).results[0], /not open/); // the same slot again
assert.equal(JSON.parse(readFileSync(process.env.BOOKINGS, "utf8")).length, 1);
assert.equal((await run([[["no_such_tool", {}]], "recovered"])).answer, "recovered");
const stuck = await run([[["list_services", {}]]]);
assert.deepEqual([stuck.answer, stuck.calls], ["Stopped: step limit reached.", 10]);

// The emergency check fires on emergencies and leaves ordinary messages alone.
assert.ok(care.emergencyReply("I have crushing chest pain") && care.emergencyReply("I can’t breathe"));
assert.ok(!care.emergencyReply("I have an itchy rash on my chest"));

console.log("ALL PASS");
