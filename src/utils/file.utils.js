import fs from "fs/promises";
import path from "path";
import { CONFIG_DIR } from "./constant.js";

const SETTINGS_FILE = path.join(CONFIG_DIR, "settings.json");

export async function getSettingsFile() {
  await fs.mkdir(CONFIG_DIR, { recursive: true, mode: 0o700 });

  try {
    const content = await fs.readFile(SETTINGS_FILE, "utf8");
    const settings = JSON.parse(content);

    if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
      throw new Error("Settings must contain a JSON object.");
    }

    return settings;
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw new Error(`Could not read settings at ${SETTINGS_FILE}: ${error.message}`, {
        cause: error,
      });
    }

    await fs.writeFile(SETTINGS_FILE, "{}\n", { encoding: "utf8", mode: 0o600 });
    return {};
  }
}

export async function saveApiKey(apiKey) {
  const normalizedKey = apiKey?.trim();
  if (!normalizedKey) {
    throw new Error("The NVIDIA API key cannot be empty.");
  }

  const settings = await getSettingsFile();
  await fs.writeFile(
    SETTINGS_FILE,
    `${JSON.stringify({ ...settings, apiKey: normalizedKey }, null, 2)}\n`,
    { encoding: "utf8", mode: 0o600 },
  );
}

export async function getNvidiaApiKey() {
  const apiKey = process.env.NVIDIA_API_KEY?.trim() || (await getSettingsFile()).apiKey;

  if (typeof apiKey !== "string" || !apiKey.trim()) {
    return { error: "NVIDIA_API_KEY is not configured." };
  }

  return { apiKey: apiKey.trim() };
}
