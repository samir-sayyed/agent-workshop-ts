import type OpenAI from "openai";

export type Message = OpenAI.ChatCompletionMessageParam;
export type Tool = {
  run: (args: any) => unknown;
  askFirst?: boolean;
  schema: {
    description: string;
    parameters: { type: "object"; properties: object; required?: string[] };
  };
};
type Approve = (name: string, args: object) => Promise<boolean>;

export async function runAgent(
  client: OpenAI, model: string, messages: Message[], tools: Record<string, Tool>,
  { approve = async () => false, maxSteps = 10 }: { approve?: Approve; maxSteps?: number } = {},
) {
  const schemas = Object.entries(tools)
    .map(([name, t]) => ({ type: "function" as const, function: { name, ...t.schema } }));
  for (let step = 0; step < maxSteps; step++) {
    const { data: response, response: raw } = await client.chat.completions
      .create({ model, messages, tools: schemas }).withResponse();
    // LiteLLM sends the price of each call in this header; Anthropic does not.
    const cost = raw.headers.get("x-litellm-response-cost");
    const usage = response.usage!;
    const price = cost ? `, $${cost}` : "";
    console.log(`  [model] ${model}: sent ${messages.length} messages, `
      + `${usage.prompt_tokens} tokens in, ${usage.completion_tokens} out${price}`);

    const reply = response.choices[0].message;
    messages.push(reply);
    if (!reply.tool_calls?.length) return reply.content; // no tool wanted: the agent is done

    for (const call of reply.tool_calls) {
      if (call.type !== "function") continue;
      const name = call.function.name;
      let result;
      try {
        const args = JSON.parse(call.function.arguments);
        const tool = tools[name];
        // The model's arguments are untrusted: check that the required ones are there.
        const missing = tool.schema.parameters.required?.filter((key) => !(key in args));
        if (missing?.length) throw new Error(`missing ${missing.join(", ")}`);
        if (tool.askFirst && !(await approve(name, args))) {
          result = "Not run: the user was shown this action and chose no. "
            + "Ask what they want instead.";
        } else {
          result = await tool.run(args);
        }
      } catch (e) {
        result = `Tool error: ${e}`; // the model reads this and can recover
      }
      const text = typeof result === "string" ? result : JSON.stringify(result);
      console.log(`  [tool]  ${name}(${call.function.arguments}) -> ${text.slice(0, 80)}`);
      messages.push({ role: "tool", tool_call_id: call.id, content: text });
    }
  }
  return "Stopped: step limit reached.";
}
