import { ChatOpenAI } from "@langchain/openai";
import { ToolMessage } from "langchain";
import { getNvidiaApiKey } from "../../utils/file.utils.js";
import * as fileTools from "../tools/files.tool.js";
import { askQuestion } from "../../utils/readline.js";

const NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1";
const NVIDIA_MODEL = "nvidia/nemotron-3.5-bolt-e4b";
const tools = Object.values(fileTools);

export async function LLMNode(state) {
  const { apiKey, error } = await getNvidiaApiKey();
  if (error) {
    throw new Error(error);
  }

  const model = new ChatOpenAI({
    apiKey,
    model: NVIDIA_MODEL,
    configuration: { baseURL: NVIDIA_BASE_URL },
  });
  const stream = await model.bindTools(tools).stream(state.messages);

  let aiMessage;
  for await (const chunk of stream) {
    if (chunk.text) {
      process.stdout.write(chunk.text);
    }
    aiMessage = aiMessage ? aiMessage.concat(chunk) : chunk;
  }
  process.stdout.write("\n");

  return {
    messages: [...state.messages, ...(aiMessage ? [aiMessage] : [])],
  };
}

export async function ToolNode(state) {
  const lastMessage = state.messages[state.messages.length - 1];
  const toolResults = [];

  for (const toolCall of lastMessage.tool_calls ?? []) {
    const selectedTool = fileTools[toolCall.name];
    if (!selectedTool) {
      throw new Error(`The model requested an unknown tool: ${toolCall.name}`);
    }

    if (toolCall.name === "upsertFiles") {
      const fileNames = toolCall.args.files.map((file) => file.path).join(", ");
      process.stdout.write(`[Tool]: Update files ${fileNames}\n`);
      const confirmation = await askQuestion("Apply these changes? (yes/no): ");
      if (confirmation.trim().toLowerCase() !== "yes") {
        toolResults.push(
          new ToolMessage({
            content: "User declined the file changes.",
            tool_call_id: toolCall.id,
          }),
        );
        continue;
      }
    }

    process.stdout.write(`[Tool]: ${toolCall.name}\n`);
    toolResults.push(await selectedTool.invoke(toolCall));
  }

  return {
    messages: [...state.messages, ...toolResults],
  };
}
