# Agent workshop (TypeScript)

Build an agent from an empty file: a loop, some tools, some knowledge, some rules.

This is a teaching demo. Slots and bookings are invented. Never enter real patient information.
The Python version of the same workshop is in `samir-sayyed/agent-workshop`.

## Run

Needs Node 24 or newer. Node runs the `.ts` files directly, so there is no build step.

    npm install
    cp .env.example .env      # then put your key in .env
    node --env-file=.env main.ts

Press Enter on an empty line to quit.

## Check it works

    node --no-warnings test_offline.ts          # no key needed
    npm run check                               # type check
    node --env-file=.env preflight.ts           # real model, a few hundred tokens
    node --env-file=.env test_care.ts           # real model, ten conversations, about 15 seconds
    node --env-file=.env context.ts             # memory and cost: one chat sent four ways, about 30 seconds

Bookings are kept in `bookings.json` between runs and slots run out. Delete it to start clean.

## The other two agents

    node --env-file=.env --no-warnings data.ts  # data detective; makes visits.db the first time
    node --env-file=.env qa.ts                  # QA explorer; opens your Chrome

Both run on the same `agent.ts`. Add your own question in quotes after the file name. `--no-warnings` hides Node's
notice that its built-in SQLite is still experimental.

## Steps

| Branch | Adds |
|---|---|
| `step-1-forget` | A model call with no history, so it forgets |
| `step-1-loop` | A model call and the conversation history |
| `step-2-tools` | Tools, and the loop that runs them |
| `step-3-knowledge` | The service's rules in the system prompt |
| `step-4-guardrails` | Approval, a step limit, and checks in code |
| `step-5-tests` | Ten conversations; the double-booking test fails on purpose |
| `step-5-fix` | The double booking fixed in code |
| `step-6-memory` | Memory and cost: one chat sent four ways, compaction and caching |
| `step-7-data` | A data detective: new prompt, one SQL tool, same loop |
| `step-8-qa` | A QA explorer: new prompt, four browser tools, same loop |

## For the presenter

`presenter/` has the opening slides (`workshop-slides.pptx`, with speaker notes) and a step-by-step guide
(`workshop-guide.html`). The guide gives away the answers, so keep it off the shared screen. Both files are on `main` only,
so they are not there while a step branch is checked out.

`presenter/snippets.md` builds the agent live: paste each step into an empty `~/agent-live`, in order. Its blocks are cut
from the branches by `presenter/make_snippets.ts`, and `presenter/check_snippets.ts` proves that pasting them rebuilds
every branch. After changing a branch, run both again:

    node presenter/make_snippets.ts . presenter/snippets.md
    node presenter/check_snippets.ts presenter/snippets.md . /tmp/snippet-check          # add --live to run every step on the model

The guide is plain HTML: edit `workshop-guide.html` directly.
