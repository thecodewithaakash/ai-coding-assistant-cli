# AI Coding Assistant CLI

**Developer tools · Node.js · LangGraph · LangChain · Zod**

This terminal assistant helps a developer explore a codebase and edit files. The central design decision was to separate the model's ability to propose a change from the user's authority to apply it.

## Example workflow

A developer asks the assistant to find the configuration loader and update its default timeout. The assistant can search the workspace, read the relevant file, and propose a write. The developer can decline the write and continue the conversation without applying the edit.

## Five workspace tools

The assistant can list directories, search text, inspect metadata, read up to 20 text files per request, and create or update files. Separating metadata from content lets the assistant check file sizes before reading. A write request lists the affected paths for approval.

## How a turn works

| Stage | Responsibility |
| --- | --- |
| Model response | Stream NVIDIA Nemotron output through an OpenAI-compatible API. |
| Routing | Use LangGraph to decide whether to call a tool or return a response. |
| Input validation | Validate tool arguments with Zod before execution. |
| Workspace access | Restrict file operations to the working directory and exclude environment files. |
| Write approval | Ask the developer before creating or updating a file. |
| Follow-up | Return tool results to the conversation so the next step can use the actual file contents. |

## Why separate validation and approval?

A well-formed path can point outside the workspace. A valid path inside the workspace can still refer to a file the developer wants to keep unchanged. Input validation, path checks, and write approval address those three decisions separately.

Requiring approval for every write adds friction to multi-file changes. A future improvement would show a combined diff for review while keeping the final decision with the developer.

## Test coverage

All four workspace tests passed locally. They cover attempts to access parent directories and environment files, filtering dependency folders during search, rejecting empty search queries, and reading and writing files in a test workspace.

## Run locally

1. Install Node.js 20 or newer and run `npm ci`.
2. Copy `.env.example` to `.env` and supply your NVIDIA API key. Alternatively, set `NVIDIA_API_KEY` in your shell. The interactive setup can save a key in plain text at `~/.beta/settings.json`.
3. Run `npm start` in the repository or run `node /absolute/path/to/cli.js` from a workspace with the environment variable set.

Try asking “Which file defines the workspace boundaries?” Use `/help` for commands and `/exit` to quit. File contents returned by tools can be sent to the model provider. Use a workspace without sensitive files.

Run `npm test` for the local workspace tests. No model key is required.

[Portfolio](https://github.com/thecodewithaakash)
