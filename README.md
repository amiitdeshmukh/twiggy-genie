# Twiggy Genie

Twiggy Genie is Amit Deshmukh's solo India AI Open Round 2 AI Engineer (Build) project. The goal is food ordering from any compatible AI assistant over remote MCP, with a dedicated streaming Genie web application.

**Current state (24 Dec 2026):** the commerce REST API includes checkout and tracking. See [STATUS](docs/STATUS.md) for verification and pending integrations.

## Competition

- Build window: 21–27 December 2026, deadline 27 December at 23:59 IST.
- Target submission: 26 December evening IST.
- Public repository created after 21 December, meaningful commits across build days.
- Live application available until 31 January 2027.
- Scoring: 50% project, 50% 20-minute AI walkthrough. Broken mandatory functionality caps the score.
- Submission requires repository and live links, a three-line description (maximum 600 characters) and the required declaration. Walkthrough invite/completion timing varies across supplied sources; verify current instructions.

[Assignment](https://indiaaiopen.acciojob.com/aiopen/) · [Rules](https://acciojob.com/aiopen/rules)

## Product and architecture

Genie will connect to the same MCP server used by external assistants. MCP calls the Twiggy commerce REST API using the user's bearer token. REST owns business rules and PostgreSQL. See [architecture](ARCHITECTURE.md).

Required journey: login → ask → search → menu → add → coupon → address → confirm order → track. Streaming chat, visible tool calls with arguments/results, structured restaurant/dish cards, live cart, tracking and mobile layout are mandatory. The ten required tools and their REST mappings are listed in the [MCP contract](docs/contracts/mcp-tools.md).

## Repository

| Location | Purpose |
|---|---|
| frontend/genie | Next.js App Router, TypeScript, Tailwind, npm |
| backend/server.py | Single-port REST, MCP and agent entry point |
| backend/api | FastAPI commerce service |
| backend/mcp-server | Python MCP SDK remote server |
| backend/agent | Genie streaming chat, MCP client and Gemini fallback |
| dataset/twiggy_genie_v1 | Original assignment dataset |
| docs | Project knowledge and contracts |
| skills | Three agent workflow playbooks |
| AGENTS.md | Agent onboarding and routing |

## Local setup

Requirements: Node.js and npm compatible with the generated package manifest, Python 3.12+, uv and a Neon PostgreSQL database.

Set `DATABASE_URL` to the development Neon connection string in the gitignored root `.env`. Use [.env.example](.env.example) as a template. To run all backend components on one port, follow the [deployment runbook](docs/deployment.md#local-and-environment).

For the standalone workflow, start these commands in separate terminals from the repository root:

```sh
cd frontend/genie
npm install
npm run dev
```

```sh
cd backend/api
uv sync
uv run --env-file ../../.env uvicorn app.main:app --reload --port 8000
```

```sh
cd backend/mcp-server
uv sync
uv run python -m app.main
```

Start the standalone agent per the [agent README](backend/agent/README.md). See the [REST contract](docs/contracts/rest-api.md) for endpoints, the [MCP README](backend/mcp-server/README.md) for Bearer setup, and the [Genie frontend](frontend/genie/README.md) for sign-in, chat, cart and checkout.

## Dataset

The original v1 dataset contains 120 restaurants across six cities, 3,000 dishes and 40 sample intents. Original IDs must remain intact. Some descriptions contain deliberate prompt injections. Read the [dataset README](dataset/twiggy_genie_v1/README.md), [domain rules](docs/domain-rules.md) and [evaluation plan](docs/testing-and-evals.md). Confirm public redistribution permission before repository publication.

## Knowledge index

- [Agent instructions](AGENTS.md)
- [Status](docs/STATUS.md)
- [REST contract](docs/contracts/rest-api.md)
- [MCP contract](docs/contracts/mcp-tools.md)
- [Domain rules](docs/domain-rules.md)
- [Edge cases](docs/edge-cases.md)
- [Security](docs/security.md)
- [Feature flags](docs/feature-flags.md)
- [Testing and evaluations](docs/testing-and-evals.md)
- [Deployment](docs/deployment.md)
- [Decisions](docs/decisions.md)
- [AI usage](docs/ai-usage.md)
