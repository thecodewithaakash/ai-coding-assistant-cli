import fs from "fs/promises";
import path from "path";
import { tool } from "langchain";
import * as z from "zod";
import {
  assertWorkspacePath,
  listWorkspaceFiles,
  searchWorkspace,
} from "../../utils/workspace.utils.js";

const fileSchema = z.object({
  path: z.string().min(1).describe("File path relative to the current workspace"),
});

export const upsertFiles = tool(
  async function ({ files }) {
    const preparedFiles = await Promise.all(
      files.map(async (file) => {
        if (Buffer.byteLength(file.content, "utf8") > 1024 * 1024) {
          throw new Error(`File exceeds the 1 MB limit: ${file.path}`);
        }

        return {
          path: await assertWorkspacePath(file.path),
          content: file.content,
        };
      }),
    );

    await Promise.all(
      preparedFiles.map(async (file) => {
        await fs.mkdir(path.dirname(file.path), { recursive: true });
        await assertWorkspacePath(file.path);
        await fs.writeFile(file.path, file.content, "utf8");
      }),
    );

    return `Updated ${preparedFiles.length} file(s).`;
  },
  {
    name: "upsertFiles",
    description:
      "Create or update up to 20 files inside the current workspace. File changes require user approval.",
    schema: z.object({
      files: z
        .array(
          z.object({
            path: fileSchema.shape.path,
            content: z.string(),
          }),
        )
        .min(1)
        .max(20),
    }),
  },
);

export const listFiles = tool(
  async function ({ folder }) {
    const files = await listWorkspaceFiles(folder);
    const suffix = files.length === 500 ? " (showing the first 500)" : "";
    return `${JSON.stringify(files, null, 2)}${suffix}`;
  },
  {
    name: "listFiles",
    description:
      "List workspace files recursively. Skips dependencies, build output, and environment files.",
    schema: z.object({
      folder: z.string().default(".").describe("Workspace folder to list"),
    }),
  },
);

export const readFiles = tool(
  async function ({ files }) {
    const results = await Promise.all(
      files.map(async (file) => {
        const safePath = await assertWorkspacePath(file.path);
        const stats = await fs.stat(safePath);
        if (!stats.isFile()) {
          throw new Error(`Not a file: ${file.path}`);
        }
        if (stats.size > 100 * 1024) {
          throw new Error(`File exceeds the 100 KB read limit: ${file.path}`);
        }

        return {
          path: path.relative(process.cwd(), safePath),
          content: await fs.readFile(safePath, "utf8"),
        };
      }),
    );
    return JSON.stringify(results);
  },
  {
    name: "readFiles",
    description: "Read up to 20 text files inside the current workspace.",
    schema: z.object({
      files: z.array(fileSchema).min(1).max(20),
    }),
  },
);

export const searchFiles = tool(
  async function ({ query, folder }) {
    const matches = await searchWorkspace(query, folder);
    return matches.length
      ? JSON.stringify(matches, null, 2)
      : `No matches found for "${query}".`;
  },
  {
    name: "searchFiles",
    description:
      "Search workspace text files for a case-insensitive literal string. Skips large files, dependencies, and environment files.",
    schema: z.object({
      query: z.string().min(1),
      folder: z.string().default("."),
    }),
  },
);

export const getFileInfo = tool(
  async function ({ filePath }) {
    const safePath = await assertWorkspacePath(filePath);
    const stats = await fs.stat(safePath);
    return JSON.stringify({
      path: path.relative(process.cwd(), safePath),
      type: stats.isDirectory() ? "directory" : "file",
      sizeBytes: stats.size,
      modifiedAt: stats.mtime.toISOString(),
    });
  },
  {
    name: "getFileInfo",
    description: "Get the type, size, and last-modified time of a workspace path.",
    schema: z.object({
      filePath: z.string().min(1).describe("Path relative to the current workspace"),
    }),
  },
);
