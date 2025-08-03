const ManualNavigationCollector = require("./manual-collector");
const chalk = require("chalk");

// Enhanced version with multiple trigger options
class EnhancedManualCollector extends ManualNavigationCollector {
  async setupKeyboardListener() {
    // Inject script to listen for multiple key combinations
    await this.page.evaluateOnNewDocument(() => {
      document.addEventListener("keydown", (event) => {
        let triggerDetected = false;
        let triggerType = "";

        // Option 1: Ctrl+D (Download)
        if (event.ctrlKey && event.key.toLowerCase() === "d") {
          event.preventDefault();
          event.stopPropagation();
          triggerDetected = true;
          triggerType = "Ctrl+D";
        }

        // Option 2: Ctrl+Shift+D
        if (
          event.ctrlKey &&
          event.shiftKey &&
          event.key.toLowerCase() === "d"
        ) {
          event.preventDefault();
          event.stopPropagation();
          triggerDetected = true;
          triggerType = "Ctrl+Shift+D";
        }

        // Option 3: F12 key
        if (event.key === "F12") {
          event.preventDefault();
          event.stopPropagation();
          triggerDetected = true;
          triggerType = "F12";
        }

        if (triggerDetected) {
          window.startDownload = true;
          console.log(`🔥 ${triggerType} DETECTED - STARTING DOWNLOAD!`);

          // Show visual feedback
          const notification = document.createElement("div");
          notification.style.cssText = `
                        position: fixed;
                        top: 20px;
                        right: 20px;
                        background: #ff4444;
                        color: white;
                        padding: 15px;
                        border-radius: 5px;
                        z-index: 10000;
                        font-weight: bold;
                        box-shadow: 0 4px 6px rgba(0,0,0,0.3);
                    `;
          notification.textContent = `🔥 ${triggerType} - DOWNLOAD STARTING!`;
          document.body.appendChild(notification);

          // Remove notification after 3 seconds
          setTimeout(() => {
            if (notification.parentNode) {
              notification.parentNode.removeChild(notification);
            }
          }, 3000);
        }
      });
    });

    // Override process termination for Ctrl+C in Node.js
    process.removeAllListeners("SIGINT");
    process.on("SIGINT", () => {
      console.log(
        chalk.yellow("\n⚠️ Terminal Ctrl+C detected - but browser stays open!")
      );
      console.log(
        chalk.blue("💡 Use these keys IN THE BROWSER to start downloads:")
      );
      console.log(chalk.white("   • Ctrl+D (most reliable)"));
      console.log(chalk.white("   • Ctrl+Shift+D"));
      console.log(chalk.white("   • F12 key"));
      console.log(chalk.white("🔄 Or close browser manually to exit"));
    });

    // Check for download trigger
    setInterval(async () => {
      try {
        const shouldStartDownload = await this.page.evaluate(() => {
          return window.startDownload === true;
        });

        if (shouldStartDownload && !this.downloadStarted) {
          await this.startDownload();
        }
      } catch (error) {
        // Page might be navigating, ignore errors
      }
    }, 300);
  }
}

console.log(
  chalk.blue.bold(
    "╔══════════════════════════════════════════════════════════╗"
  )
);
console.log(
  chalk.blue.bold("║     100xDevs Enhanced Manual Video Collector            ║")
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
  chalk.green("  4. Use trigger keys IN THE BROWSER to start downloading")
);

console.log(chalk.yellow("\n⚡ Download Trigger Options:"));
console.log(
  chalk.white("  • Ctrl+D (recommended - won't conflict with terminal)")
);
console.log(chalk.white("  • Ctrl+Shift+D (alternative)"));
console.log(chalk.white("  • F12 key (simple option)"));

console.log(chalk.yellow("\n⚠️  Important Notes:"));
console.log(chalk.white("  • Session saved automatically after login"));
console.log(chalk.white("  • Terminal Ctrl+C won't stop the process"));
console.log(chalk.white("  • Must press trigger keys IN THE BROWSER window"));
console.log(chalk.white("  • Browser stays open until you close it manually"));

console.log(chalk.blue("\n🚀 Starting in 3 seconds...\n"));

setTimeout(async () => {
  const collector = new EnhancedManualCollector();

  try {
    await collector.initialize();
    await collector.startCollection();
  } catch (error) {
    console.error(chalk.red("❌ Error:"), error);
    process.exit(1);
  }
}, 3000);
