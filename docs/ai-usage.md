# AI usage log

Record assistance, Amit's decisions and actual verification continuously. This is a factual development log; distinguish supplied history from direct execution.

| Date | Assistance and human decisions | Verification |
|---|---|---|
| 22 Dec 2026 | Muse supplied assignment summary, downloaded/extracted dataset at Amit's request, reported statistics and moved Codex project path to VSCode/Twiggy. | Reported by supplied context; Codex later directly observed workspace and verified counts/checksums. Official full schema transcription pending. |
| 22 Dec | Muse and Codex reviewed plan; Codex recommended simplification; Amit argued for agent knowledge architecture. Agreed focused docs and three skills, simple optional flags, separate contracts/security/edge cases/deployment. | Design review only. |
| 22 Dec | Amit provided full context pack, then authorized scaffolding; corrected scope to empty Markdown and framework boilerplates. Codex cleared 17 project docs, kept cached create-next-app output and minimal FastAPI/MCP entry points. | Static Python syntax/TOML/YAML and original dataset hashes checked. Registry fetch failed; cached generator produced files but reported post-generation error. No runtime verification; Git init blocked. |
| 22 Dec | Amit authorized filling all 17 project Markdown files from supplied knowledge; Codex documented current state, pending contracts, proposed architecture, workflows and verification plan. | Documentation-only task; link/file checks and dataset/code preservation recorded in STATUS after verification. |
| 24 Dec | Amit scoped the first API slice to in-memory data and three read endpoints, and chose `veg=true` to mean at least one vegetarian dish. Codex implemented the slice and used the dataset's price band for sorting. | Five tests passed with the original JSON files and five with the generated sample. Uvicorn served the three routes and expected 404 over localhost. The dataset IDs were preserved and eight descriptions were replaced in memory. |
| 24 Dec | Amit supplied the menu, demo login and owned-address interfaces and chose process-local Bearer tokens. Codex implemented the routes and treated `veg=false` as an unfiltered menu. | All 11 local API tests passed, including menu filters, login errors and address isolation for both sample accounts. |
| 24 Dec | Amit supplied the cart and coupon contract and chose a single JSON state row in SQLite or PostgreSQL. Codex implemented the routes and persisted demo tokens with carts. | See [STATUS](STATUS.md) for local coverage and remaining deployment verification. |
| 24 Dec | Amit specified checkout and tracking, selected Neon as the runtime DB, and locked the Gemini Flash and deterministic fallback design. Codex implemented the REST slice and removed the local database service. | 29 API tests passed and the checkout persisted after a fresh Neon store load. See [STATUS](STATUS.md). |

| 24 Dec | Amit scoped the MCP slice to ten tools, chose established packages, and updated the product and deployment decisions. Codex implemented the FastMCP adapters and client setup. | Four MCP tests and 29 API regression tests passed. The live Python SDK client verified login, search, cart and missing auth. See [STATUS](STATUS.md). |

| 24 Dec | Amit scoped a standalone FastAPI Genie agent with LangGraph, Gemini and deterministic fallback. Codex wired both modes to authenticated MCP and used a shared deterministic checkout confirmation flow. | Six agent tests passed. Live fallback search, menu and cart used the configured Neon database. LangGraph streaming was checked with a fake model. See [STATUS](STATUS.md#genie-agent-verification). |

| 24 Dec | Amit scoped the Genie slice to the design system, demo sign-in, responsive shell and REST-backed cart. Codex implemented the warm DM Sans theme, draft suggestions and cart controls. | Production build and lint passed. Chrome verified sign-in against Neon and cart mutations against an isolated database. See [STATUS](STATUS.md#genie-shell-verification). |

| 24 Dec | Amit scoped the Genie chat slice to streaming text, tool activity and catalog cards, with checkout and tracking UI deferred. Codex added chat-backed card actions and cart refresh. | Chrome verified the live fallback path and connection retry at desktop and mobile sizes. Lint and the webpack production build passed. See [STATUS](STATUS.md#genie-chat-verification). |

Amit must be able to explain service boundaries, auth, pricing, coupons, transactions, prompt injection and streaming, debug a real failure and make a small live change during the 20-minute walkthrough. Review generated changes before authorized commits; record human decisions and reproducible checks. Do not claim AI-assisted implementation or test completion that has not happened.

The 22 December documentation check found 17 non-empty Markdown files, all relative link targets present and all seven original dataset file hashes unchanged.
