#!/usr/bin/env node

/**
 * CLI script for the Enhanced Video Downloader
 */

const { spawn } = require("child_process");
const path = require("path");

// Run the enhanced downloader
const downloaderPath = path.join(__dirname, "enhanced-downloader.js");
const child = spawn("node", [downloaderPath, ...process.argv.slice(2)], {
  stdio: "inherit",
});

child.on("exit", (code) => {
  process.exit(code);
});
