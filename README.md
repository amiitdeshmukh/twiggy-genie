# Twiggy Genie

Twiggy Genie is Amit Deshmukh's solo India AI Open Round 2 AI Engineer (Build) project. The goal is food ordering from any compatible AI assistant over remote MCP, with a dedicated streaming Genie web application.

**Current state (22 Dec 2026):** framework boilerplates and project knowledge only. Commerce, authenticated MCP, Genie UI, evaluator credentials and live URLs are pending. See [STATUS](docs/STATUS.md).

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
| frontend/genie | Next.js App Router, TypeScript, Tailwind, pnpm |
| backend/api | FastAPI commerce service |
| backend/mcp-server | Python MCP SDK remote server |
| dataset/twiggy_genie_v1 | Original assignment dataset |
| docs | Project knowledge and contracts |
| skills | Three agent workflow playbooks |
| AGENTS.md | Agent onboarding and routing |

## Local boilerplate setup

Requirements: Node.js and pnpm compatible with the generated package manifest, Python 3.12+ and uv, Docker with Compose for PostgreSQL. Dependencies, lockfiles and runtime are not yet verified.

From the root, run `docker compose up -d postgres` when Docker is available. Root [.env.example](.env.example) contains development-only PostgreSQL defaults.

In separate terminals starting at repository root:

```sh
cd frontend/genie
pnpm install
pnpm dev
```

```sh
cd backend/api
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

```sh
cd backend/mcp-server
uv sync
uv run python -m app.main
```

The current frontend is a generated demo; API declares GET /health with provisional response; the MCP entry point declares Streamable HTTP with zero tools and no authentication. Run MCP locally only. MCP URL/port and authenticated external-client connection instructions will be documented after verification. Test logins are pending seeded account decisions. Deployment is pending authorization and account verification.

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
