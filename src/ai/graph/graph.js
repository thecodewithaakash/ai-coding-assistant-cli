import { StateGraph, START, END } from "@langchain/langgraph";
import { HumanMessage, SystemMessage } from "langchain";
import * as z from "zod";
import { LLMNode, ToolNode } from "./node.js";
import { askQuestion } from "../../utils/readline.js";

const stateSchema = z.object({
  messages: z.array(z.any()),
});

const graph = new StateGraph(stateSchema)
  .addNode("LLMNode", LLMNode)
  .addNode("ToolNode", ToolNode)
  .addEdge(START, "LLMNode")
  .addEdge("ToolNode", "LLMNode")
  .addConditionalEdges(
    "LLMNode",
    (state) =>
      state.messages[state.messages.length - 1]?.tool_calls?.length
        ? "ToolNode"
        : END,
    ["ToolNode", END],
  )
  .compile();

export default async function initGraph() {
  const messages = [
    new SystemMessage(`
      You are a helpful coding assistant. Respond clearly and concisely.
      Work only within the current workspace: ${process.cwd()}.
      Ask before creating or changing files. Never expose environment files or secrets.
    `),
  ];

  while (true) {
    const response = await askQuestion("[User]: ");
    if (response === null) {
      break;
    }
    const input = response.trim();

    if (input === "/bye" || input === "/exit") {
      break;
    }
    if (input === "/help") {
      process.stdout.write("Commands: /help, /exit (or /bye)\n");
      continue;
    }
    if (!input) {
      continue;
    }

    messages.push(new HumanMessage(input));
    const result = await graph.invoke({ messages });
    messages.splice(0, messages.length, ...result.messages);
  }
}
