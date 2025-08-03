const ManualNavigationCollector = require("./manual-collector");
const chalk = require("chalk");

console.log(
  chalk.blue.bold(
    "╔══════════════════════════════════════════════════════════╗"
  )
);
console.log(
  chalk.blue.bold("║           100xDevs Manual Video Collector               ║")
);
console.log(
  chalk.blue.bold(
    "╚══════════════════════════════════════════════════════════╝"
  )
);

console.log(chalk.white("\n📋 How it works:"));
console.log(chalk.green("  1. Browser opens in visible mode (not headless)"));
console.log(chalk.green("  2. You manually login and navigate through course"));
console.log(
  chalk.green("  3. All links and videos are automatically collected")
);
console.log(
  chalk.green("  4. Press Ctrl+C IN THE BROWSER to start downloading")
);

console.log(chalk.yellow("\n⚠️  Important Notes:"));
console.log(chalk.white("  • Browser will stay open for manual navigation"));
console.log(chalk.white("  • Session will be saved automatically after login"));
console.log(chalk.white("  • Press Ctrl+C in BROWSER window (not terminal)"));
console.log(chalk.white("  • Terminal Ctrl+C won't close the process"));
console.log(
  chalk.white("  • All collected data is saved for future reference")
);

console.log(chalk.blue("\n🚀 Starting in 3 seconds...\n"));

setTimeout(async () => {
  const collector = new ManualNavigationCollector();

  try {
    await collector.initialize();
    await collector.startCollection();
  } catch (error) {
    console.error(chalk.red("❌ Error:"), error);
    process.exit(1);
  }
}, 3000);
