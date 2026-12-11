/** QA explorer: node --env-file=.env qa.ts
Same agent.ts as Care Navigator. Only the prompt and the tools are new. Uses your installed Chrome. */
import { chromium, type Page } from "playwright";

import { runAgent, type Message, type Tool } from "./agent.ts";

const PAGE = new URL("clinic.html", import.meta.url).href; // the agent can open this page and no other

const SYSTEM = `You are a tough QA engineer testing a booking form in a real browser. Today is ${new Date().toLocaleDateString("en-CA")}.
Plan a few cases first: a normal booking, every choice in every list, missing fields, and values at the limits.
After each action, compare what the page shows with what you entered and with what the page promises.
Report only bugs you saw happen. For each one give: title, steps, expected, actual. Keep it short.`;

const QUESTION = "Test this booking form. Try to break it, then report the bugs.";

function browserTools(page: Page): Record<string, Tool> {
  const readPage = () => page.locator("body").ariaSnapshot();

  const openPage = async () => {
    await page.goto(PAGE);
    return readPage();
  };

  const fill = async ({ label, value }: { label: string; value: string }) => {
    const field = page.getByLabel(label);
    if ((await field.evaluate((e) => e.tagName)) === "SELECT") await field.selectOption({ label: value });
    else await field.fill(value);
    return "Done.";
  };

  const click = async ({ button }: { button: string }) => {
    await page.getByRole("button", { name: button }).click();
    return readPage();
  };

  const tool = (run: Tool["run"], description: string, ...params: string[]): Tool => ({ run, schema: { description, parameters: {
    type: "object", properties: Object.fromEntries(params.map((name) => [name, { type: "string" }])), required: params } } });

  return {
    open_page: tool(openPage, "Open the booking form fresh. Returns what is on the page."),
    fill: tool(fill, "Set a field, found by its label. Dates are YYYY-MM-DD. For a list, give the option's text.", "label", "value"),
    click: tool(click, "Click a button by its name. Returns what the page shows afterwards.", "button"),
    read_page: tool(readPage, "Read what is on the page now."),
  };
}

if (import.meta.main) {
  const { MODEL, client } = await import("./main.ts");
  const question = process.argv.slice(2).join(" ") || QUESTION;
  console.log("\nyou>", question);
  const hidden = Boolean(process.env.HEADLESS);
  const browser = await chromium.launch({ channel: "chrome", headless: hidden, slowMo: hidden ? 0 : 400 });
  const page = await browser.newPage();
  page.setDefaultTimeout(3000);
  const messages: Message[] = [{ role: "system", content: SYSTEM }, { role: "user", content: question }];
  console.log("\nagent>", await runAgent(client, MODEL, messages, browserTools(page), { maxSteps: 40 }));
  await browser.close();
}
