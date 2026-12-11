/** Memory and cost: node --env-file=.env context.ts
A model remembers nothing between calls. We play one 12-turn chat four ways and count what each way sends. */
import type { Message } from "./agent.ts";

const CHAT = [ // what the parent types, one message per turn
  "Hi, I'm asking for my son Leo. He's 2 years old.",
  "He's had a runny nose since Monday, and no fever.",
  "What kinds of visit do you offer?",
  "Is a video visit OK for a runny nose?",
  "How long does a visit usually take?",
  "Can I join from my tablet?",
  "What should I have ready before the visit?",
  "Can his dad join the call from work?",
  "OK, I'll think about it.",
  "One more question before I go.",
  "Actually, never mind.",
  "Remind me: how old is my son?",
];
const KEEP = 5; // the last two turns plus the new message, word for word

// $ per million tokens for Claude Haiku 5.5, from Anthropic's price list on 2026-12-05. Change them for another model.
const PRICE = { input: 0.10, cacheWrite: 0.125, cacheRead: 0.01 };
const MIN_CACHE = 512; // shorter prompts are not cached

type Usage = { prompt_tokens: number; prompt_tokens_details?: { cached_tokens?: number } | null };
type State = { calls: [Message[], Usage][]; turns: number[]; summary?: string; done?: number; answer?: string };
type Way = (history: Message[], state: State) => Message[] | Promise<Message[]>;

// Loaded only when this file is run, so the offline tests can load it without a key.
const { MODEL, SYSTEM, client } = import.meta.main ? await import("./main.ts") : ({} as typeof import("./main.ts"));

const sendAll: Way = (history) => [{ role: "system", content: SYSTEM }, ...history];

const lastTurns: Way = (history) => [{ role: "system", content: SYSTEM }, ...history.slice(-KEEP)];

// Like sendAll, but the prompt starts with the time, so no two requests start the same way.
const clockFirst: Way = (history) => [{ role: "system", content: `Time now: ${new Date().toISOString()}\n\n${SYSTEM}` }, ...history];

// When the chat gets long, a model call turns the older part into a short summary.
const compaction: Way = async (history, state) => {
  const done = state.done ?? 0;
  if (history.length - done > 2 * KEEP) {
    const cut = history.length - KEEP;
    const old = history.slice(done, cut).map((m) => `${m.role}: ${m.content}`).join("\n");
    const ask: Message[] = [
      { role: "system", content: "Summarise this chat in at most 60 words for a colleague who will continue it. "
        + "Keep every fact about the patient: name, age, symptoms, fever and any booking." },
      { role: "user", content: `Earlier summary: ${state.summary ?? "none"}\n\nNew messages:\n${old}` }];
    const response = await client.chat.completions.create({ model: MODEL, messages: ask });
    state.calls.push([ask, response.usage!]);
    state.summary = response.choices[0].message.content!;
    state.done = cut;
  }
  const system = SYSTEM + (state.summary ? `\n\nSummary of the chat so far: ${state.summary}` : "");
  return [{ role: "system", content: system }, ...history.slice(state.done ?? 0)];
};

async function play(way: Way) {
  const history: Message[] = [], state: State = { calls: [], turns: [] };
  for (const text of CHAT) {
    history.push({ role: "user", content: text });
    const sent = await way(history, state);
    const response = await client.chat.completions.create({ model: MODEL, messages: sent });
    state.calls.push([sent, response.usage!]);
    state.turns.push(response.usage!.prompt_tokens);
    history.push({ role: "assistant", content: response.choices[0].message.content });
  }
  state.answer = String(history.at(-1)!.content);
  return state;
}

/** What the tokens sent cost. Answers cost the same either way, so they are left out. With cached = true, a request that
starts with the whole previous request reads that part from the cache at a tenth of the price, and writes the rest to the
cache at 1.25 times the price. */
export function dollars(calls: [Message[], Usage][], cached: boolean) {
  let total = 0, previous: [Message[], number] | undefined;
  for (const [sent, usage] of calls) {
    const reuse = cached && previous && previous[1] >= MIN_CACHE
      && JSON.stringify(sent.slice(0, previous[0].length)) === JSON.stringify(previous[0]);
    const hit = reuse ? previous![1] : 0;
    const fresh = usage.prompt_tokens - hit;
    total += hit * PRICE.cacheRead + fresh * (cached ? PRICE.cacheWrite : PRICE.input);
    previous = [sent, usage.prompt_tokens];
  }
  return total / 1_000_000;
}

if (import.meta.main) {
  const ways = { "send all": sendAll, "last 2 turns": lastTurns, compaction, "all, clock first": clockFirst };
  console.log(`One ${CHAT.length}-turn chat, sent four ways to ${MODEL}. About 30 seconds.\n`);
  const results = await Promise.all(Object.values(ways).map(play));
  const row = (label: string, values: (string | number)[]) =>
    console.log(label.padEnd(22) + values.map((v) => String(v).padStart(18)).join(""));
  const n = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 0 });
  row("", Object.keys(ways));
  CHAT.forEach((_, turn) => row(`turn ${String(turn + 1).padStart(2)}, tokens sent`, results.map((r) => n(r.turns[turn]))));
  row("all calls, tokens", results.map((r) => n(r.calls.reduce((sum, [, u]) => sum + u.prompt_tokens, 0))));
  row("model calls", results.map((r) => r.calls.length));
  row("100k chats, no cache", results.map((r) => "$" + n(100_000 * dollars(r.calls, false))));
  row("100k chats, cached", results.map((r) => "$" + n(100_000 * dollars(r.calls, true))));
  row("knows Leo is 2?", results.map((r) => (/\b(2|two)\b/i.test(r.answer!) ? "yes" : "NO")));
  const reported = results.flatMap((r) => r.calls).reduce((sum, [, u]) => sum + (u.prompt_tokens_details?.cached_tokens ?? 0), 0);
  console.log(`\nThe compaction summary: ${results[2].summary}`);
  console.log("\nCost of the tokens sent, at Haiku 5.5 list prices. The cached row is an estimate"
    + (reported ? `. Your provider measured ${n(reported)} cached tokens.` : ": this provider does not report caching."));
}
