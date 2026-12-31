import fs from "fs/promises";
import path from "path";

export const MAX_WORKSPACE_FILES = 500;
const MAX_SEARCH_FILE_BYTES = 1024 * 1024;
const IGNORED_DIRECTORIES = new Set([".git", "node_modules", ".next", "dist"]);

function isWithinDirectory(directory, candidate) {
  const relativePath = path.relative(directory, candidate);
  return (
    relativePath === "" ||
    (relativePath !== ".." &&
      !relativePath.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relativePath))
  );
}

function isEnvironmentFile(filePath) {
  const name = path.basename(filePath).toLowerCase();
  return name.startsWith(".env") && name !== ".env.example";
}

export function resolveWorkspacePath(filePath, workspaceRoot = process.cwd()) {
  if (typeof filePath !== "string" || !filePath.trim()) {
    throw new Error("A non-empty workspace path is required.");
  }

  const root = path.resolve(workspaceRoot);
  const resolvedPath = path.resolve(root, filePath);

  if (!isWithinDirectory(root, resolvedPath)) {
    throw new Error("Path must stay within the current workspace.");
  }
  if (isEnvironmentFile(resolvedPath)) {
    throw new Error("Environment files are not available to workspace tools.");
  }

  return resolvedPath;
}

export async function assertWorkspacePath(filePath, workspaceRoot = process.cwd()) {
  const root = await fs.realpath(workspaceRoot);
  const resolvedPath = resolveWorkspacePath(filePath, root);
  let existingPath = resolvedPath;

  while (true) {
    try {
      const actualPath = await fs.realpath(existingPath);
      if (!isWithinDirectory(root, actualPath)) {
        throw new Error("Path must not resolve outside the current workspace.");
      }
      return resolvedPath;
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }

      const parentPath = path.dirname(existingPath);
      if (parentPath === existingPath) {
        throw error;
      }
      existingPath = parentPath;
    }
  }
}

export async function listWorkspaceFiles(folder = ".", workspaceRoot = process.cwd()) {
  const root = await fs.realpath(workspaceRoot);
  const startPath = await assertWorkspacePath(folder, root);
  const startStats = await fs.stat(startPath);
  if (!startStats.isDirectory()) {
    throw new Error(`Not a directory: ${folder}`);
  }

  const files = [];
  async function visit(directory) {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));

    for (const entry of entries) {
      if (files.length >= MAX_WORKSPACE_FILES) {
        return;
      }

      if (entry.isSymbolicLink()) {
        continue;
      }

      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRECTORIES.has(entry.name)) {
          await visit(fullPath);
        }
      } else if (entry.isFile() && !isEnvironmentFile(fullPath)) {
        files.push(path.relative(root, fullPath));
      }
    }
  }

  await visit(startPath);
  return files;
}

export async function searchWorkspace(query, folder = ".", workspaceRoot = process.cwd()) {
  if (typeof query !== "string" || !query.trim()) {
    throw new Error("A non-empty search query is required.");
  }

  const root = await fs.realpath(workspaceRoot);
  const files = await listWorkspaceFiles(folder, root);
  const matches = [];
  const normalizedQuery = query.toLocaleLowerCase();

  for (const relativePath of files) {
    if (matches.length >= 100) {
      break;
    }

    const fullPath = await assertWorkspacePath(relativePath, root);
    const stats = await fs.stat(fullPath);
    if (stats.size > MAX_SEARCH_FILE_BYTES) {
      continue;
    }

    const content = await fs.readFile(fullPath, "utf8");
    if (content.includes("\0")) {
      continue;
    }

    const lines = content.split(/\r?\n/);
    for (let index = 0; index < lines.length; index += 1) {
      if (lines[index].toLocaleLowerCase().includes(normalizedQuery)) {
        matches.push({
          path: relativePath,
          line: index + 1,
          text: lines[index].slice(0, 300),
        });
        if (matches.length >= 100) {
          break;
        }
      }
    }
  }

  return matches;
}
