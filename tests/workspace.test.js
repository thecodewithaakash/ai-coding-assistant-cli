import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import {
  getFileInfo,
  readFiles,
  searchFiles,
  upsertFiles,
} from "../src/ai/tools/files.tool.js";
import {
  listWorkspaceFiles,
  resolveWorkspacePath,
  searchWorkspace,
} from "../src/utils/workspace.utils.js";

const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "claude-cli-test-"));
after(() => fs.rm(workspace, { recursive: true, force: true }));

test("workspace paths cannot escape or access environment files", () => {
  assert.throws(() => resolveWorkspacePath("../outside", workspace));
  assert.throws(() =>
    resolveWorkspacePath(path.resolve(workspace, "..", "outside"), workspace),
  );
  assert.throws(() => resolveWorkspacePath(".env", workspace));
  assert.throws(() => resolveWorkspacePath(".env.production", workspace));
  assert.equal(resolveWorkspacePath(".env.example", workspace), path.join(workspace, ".env.example"));
});

test("listing and searching skip environment files and dependency folders", async () => {
  await fs.mkdir(path.join(workspace, "node_modules"), { recursive: true });
  await fs.writeFile(path.join(workspace, "app.js"), "const value = 'Hello';\n");
  await fs.writeFile(path.join(workspace, ".env"), "NVIDIA_API_KEY=not-a-real-key\n");
  await fs.writeFile(path.join(workspace, ".env.example"), "NVIDIA_API_KEY=\n");
  await fs.writeFile(path.join(workspace, "node_modules", "hidden.js"), "Hello\n");

  const files = await listWorkspaceFiles(".", workspace);
  assert.deepEqual(files, [".env.example", "app.js"]);

  const matches = await searchWorkspace("hello", ".", workspace);
  assert.deepEqual(matches, [
    { path: "app.js", line: 1, text: "const value = 'Hello';" },
  ]);
});

test("search rejects an empty query", async () => {
  await assert.rejects(searchWorkspace("  ", ".", workspace), /non-empty search query/);
});

test("file tools search, read, inspect, and safely write workspace files", async () => {
  const originalDirectory = process.cwd();
  process.chdir(workspace);

  try {
    const searchResult = await searchFiles.invoke({ query: "hello" });
    assert.match(String(searchResult), /app\.js/);

    const readResult = await readFiles.invoke({ files: [{ path: "app.js" }] });
    assert.match(String(readResult), /const value = 'Hello'/);

    const fileInfo = await getFileInfo.invoke({ filePath: "app.js" });
    assert.match(String(fileInfo), /"type":"file"/);

    await upsertFiles.invoke({
      files: [{ path: "nested/new.txt", content: "Created safely." }],
    });
    assert.equal(
      await fs.readFile(path.join(workspace, "nested", "new.txt"), "utf8"),
      "Created safely.",
    );
    await assert.rejects(
      upsertFiles.invoke({
        files: [{ path: "../outside.txt", content: "blocked" }],
      }),
      /within the current workspace/,
    );
  } finally {
    process.chdir(originalDirectory);
  }
});
