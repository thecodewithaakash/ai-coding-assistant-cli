import { getNvidiaApiKey, saveApiKey } from "./utils/file.utils.js";
import rl, { askQuestion } from "./utils/readline.js";
import initGraph from "./ai/graph/graph.js";

async function main() {
  try {
    const settings = await getNvidiaApiKey();
    if (settings.error) {
      const apiKey = await askQuestion("NVIDIA API key: ");
      if (apiKey === null) {
        throw new Error("No API key was entered. Set NVIDIA_API_KEY or add it to .env.");
      }
      await saveApiKey(apiKey);
    }

    await initGraph();
  } finally {
    rl.close();
  }
}

export default main;
