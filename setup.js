#!/usr/bin/env node

/**
 * Setup script for 100xDevs Video Downloader
 * Checks dependencies and installs required tools
 */

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const chalk = require("chalk");

console.log(chalk.magenta("🚀 Setting up 100xDevs Video Downloader..."));

// Check Node.js version
function checkNodeVersion() {
  const nodeVersion = process.version;
  const majorVersion = parseInt(nodeVersion.slice(1).split(".")[0]);

  if (majorVersion < 14) {
    console.error(
      chalk.red("❌ Node.js 14+ is required. Current version:", nodeVersion)
    );
    process.exit(1);
  }

  console.log(chalk.green("✅ Node.js version check passed:", nodeVersion));
}

// Check if ffmpeg is installed
function checkFFmpeg() {
  try {
    execSync("ffmpeg -version", { stdio: "ignore" });
    console.log(chalk.green("✅ FFmpeg found"));
    return true;
  } catch (error) {
    console.log(
      chalk.yellow("⚠️  FFmpeg not found. Some video downloads may be slower.")
    );
    console.log(chalk.cyan("To install FFmpeg:"));
    console.log("  Windows: Download from https://ffmpeg.org/download.html");
    console.log("  macOS: brew install ffmpeg");
    console.log("  Ubuntu/Debian: sudo apt install ffmpeg");
    return false;
  }
}

// Check if Chrome/Chromium is available
function checkChrome() {
  const chromePaths = [
    "google-chrome",
    "google-chrome-stable",
    "chromium-browser",
    "chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];

  for (const chromePath of chromePaths) {
    try {
      execSync(`"${chromePath}" --version`, { stdio: "ignore" });
      console.log(chalk.green("✅ Chrome/Chromium found"));
      return true;
    } catch (error) {
      // Continue to next path
    }
  }

  console.log(
    chalk.yellow("⚠️  Chrome/Chromium not found in common locations.")
  );
  console.log(
    chalk.cyan("Puppeteer will download Chromium automatically on first run.")
  );
  return false;
}

// Create necessary directories
function createDirectories() {
  const dirs = ["downloads", "logs", "temp"];

  dirs.forEach((dir) => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(chalk.green(`📁 Created directory: ${dir}`));
    }
  });
}

// Create example config file
function createConfigFile() {
  const configPath = "config.json";

  if (!fs.existsSync(configPath)) {
    const config = {
      email: "vikkykumar700422@gmail.com",
      password: "Vikkykumar700422@",
      downloadDir: "downloads",
      maxConcurrentDownloads: 3,
      retryAttempts: 3,
      downloadQuality: "best",
      outputFormat: "mp4",
    };

    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
    console.log(chalk.green(`📄 Created config file: ${configPath}`));
  }
}

// Main setup function
async function setup() {
  try {
    console.log(chalk.blue("Checking system requirements..."));

    checkNodeVersion();
    checkFFmpeg();
    checkChrome();

    console.log(chalk.blue("\nSetting up project structure..."));
    createDirectories();
    createConfigFile();

    console.log(chalk.green("\n🎉 Setup completed successfully!"));
    console.log(chalk.cyan("\nUsage examples:"));
    console.log("  node index.js --list                    # List all courses");
    console.log(
      "  node index.js --course 3               # Download course ID 3"
    );
    console.log("  npm start -- --course 3                # Using npm script");
    console.log("  node index.js --help                   # Show help");

    console.log(chalk.cyan("\nConfiguration:"));
    console.log("  Edit config.json to change default settings");
    console.log("  Logs will be saved in the logs/ directory");
    console.log("  Downloads will be saved in the downloads/ directory");
  } catch (error) {
    console.error(chalk.red("Setup failed:"), error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  setup();
}
