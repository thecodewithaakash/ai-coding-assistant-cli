#!/usr/bin/env node
import "dotenv/config";
import main from "./src/main.js";

main().catch((error) => {
  console.error(`claude-cli: ${error.message}`);
  process.exitCode = 1;
});
