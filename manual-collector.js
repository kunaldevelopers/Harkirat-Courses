const puppeteer = require("puppeteer");
const fs = require("fs-extra");
const path = require("path");
const chalk = require("chalk");

class ManualNavigationCollector {
  constructor() {
    this.browser = null;
    this.page = null;
    this.collectedLinks = new Set();
    this.videoLinks = new Set();
    this.navigationHistory = [];
    this.ctrlPressCount = 0;
    this.isCollecting = false;
    this.downloadStarted = false;
  }

  async initialize() {
    console.log(chalk.blue("🚀 Initializing Manual Navigation Collector..."));

    this.browser = await puppeteer.launch({
      headless: false, // Browser will be visible
      defaultViewport: null,
      args: [
        "--start-maximized",
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-blink-features=AutomationControlled",
      ],
    });

    this.page = await this.browser.newPage();

    // Try to restore existing session
    await this.restoreSession();

    // Setup request interception to capture all URLs
    await this.page.setRequestInterception(true);

    this.page.on("request", (request) => {
      const url = request.url();

      // Collect all navigation links
      if (url.includes("100xdevs.com")) {
        this.collectedLinks.add(url);
        console.log(chalk.green(`📎 Link collected: ${url}`));
      }

      // Detect video links
      if (this.isVideoUrl(url)) {
        this.videoLinks.add(url);
        console.log(chalk.yellow(`🎥 Video link found: ${url}`));
      }

      request.continue();
    });

    // Track page navigation
    this.page.on("framenavigated", (frame) => {
      if (frame === this.page.mainFrame()) {
        const url = frame.url();
        this.navigationHistory.push({
          url: url,
          timestamp: new Date().toISOString(),
        });
        console.log(chalk.cyan(`🧭 Navigated to: ${url}`));

        // Auto-save session when logged in
        if (url.includes("/home") || url.includes("/courses")) {
          this.saveSession();
        }
      }
    });

    // Setup keyboard listener for Ctrl+C
    await this.setupKeyboardListener();

    console.log(chalk.green("✅ Browser launched successfully (visible mode)"));
    console.log(chalk.blue("📋 Instructions:"));
    console.log(
      chalk.white("  1. Manually navigate through the course structure")
    );
    console.log(
      chalk.white("  2. Click on weeks, videos, and any content you want")
    );
    console.log(chalk.white("  3. All links will be automatically collected"));
    console.log(
      chalk.white("  4. Press Ctrl+C IN THE BROWSER to start downloading")
    );

    return this.page;
  }

  isVideoUrl(url) {
    const videoIndicators = [
      ".mp4",
      ".m3u8",
      ".ts",
      ".mkv",
      ".avi",
      ".webm",
      "video",
      "stream",
      "media",
      "amazonaws.com",
      "cloudfront.net",
      "blob:",
      "data:video",
    ];

    return videoIndicators.some((indicator) =>
      url.toLowerCase().includes(indicator.toLowerCase())
    );
  }

  async saveSession() {
    try {
      const cookies = await this.page.cookies();
      const sessionFile = path.join(__dirname, "session.json");
      await fs.writeJSON(sessionFile, {
        cookies: cookies,
        savedAt: new Date().toISOString(),
      });
      console.log(chalk.green("💾 Session saved successfully"));
    } catch (error) {
      console.log(chalk.yellow("⚠️ Could not save session:", error.message));
    }
  }

  async restoreSession() {
    try {
      const sessionFile = path.join(__dirname, "session.json");
      if (await fs.pathExists(sessionFile)) {
        const sessionData = await fs.readJSON(sessionFile);
        await this.page.setCookie(...sessionData.cookies);
        console.log(chalk.green("🔄 Session restored successfully"));
        return true;
      }
    } catch (error) {
      console.log(chalk.yellow("⚠️ Could not restore session:", error.message));
    }
    return false;
  }

  async setupKeyboardListener() {
    // Inject script to listen for Ctrl+C key combination
    await this.page.evaluateOnNewDocument(() => {
      document.addEventListener("keydown", (event) => {
        // Detect Ctrl+C combination
        if (event.ctrlKey && event.key.toLowerCase() === "c") {
          // Prevent default copy behavior AND prevent process termination
          event.preventDefault();
          event.stopPropagation();

          window.startDownload = true;
          console.log("🔥 CTRL+C DETECTED - STARTING DOWNLOAD!");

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
          notification.textContent = "🔥 DOWNLOAD STARTING!";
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
        chalk.yellow(
          "\n⚠️ Ctrl+C detected in terminal - but browser stays open!"
        )
      );
      console.log(
        chalk.blue("💡 Press Ctrl+C in the BROWSER window to start downloads")
      );
      console.log(chalk.white("🔄 Or close browser manually to exit"));
    });

    // Check for download trigger more frequently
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
    }, 300); // Check every 300ms for faster response
  }

  async startCollection() {
    this.isCollecting = true;

    // Navigate to the main course page first to check if logged in
    console.log(chalk.blue("🎯 Checking authentication status..."));
    await this.page.goto("https://app.100xdevs.com/courses/3", {
      waitUntil: "networkidle2",
    });

    // Wait a moment to see if we get redirected to login
    await new Promise((resolve) => setTimeout(resolve, 2000));

    const currentUrl = this.page.url();

    if (
      currentUrl.includes("signin") ||
      currentUrl.includes("invalidsession")
    ) {
      console.log(chalk.yellow("🔐 Not logged in - redirecting to login page"));
      console.log(
        chalk.white("👆 Please login manually, then navigate to course")
      );
      console.log(chalk.blue("💡 Your session will be saved automatically"));
    } else {
      console.log(chalk.green("✅ Already logged in - ready to navigate!"));
    }

    console.log(chalk.green("✅ Ready for manual navigation!"));
    console.log(
      chalk.yellow("👆 You can now manually click through the course structure")
    );
    console.log(
      chalk.red("⚡ Press Ctrl+C IN THE BROWSER when ready to download!")
    );
    console.log(
      chalk.white(
        "🔄 Note: Process won't stop on terminal Ctrl+C - browser stays open"
      )
    );

    // Keep the process alive
    return new Promise((resolve) => {
      // This will keep running until download starts
      const checkInterval = setInterval(async () => {
        if (this.downloadStarted) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 1000);
    });
  }

  async startDownload() {
    if (this.downloadStarted) return;

    this.downloadStarted = true;
    console.log(
      chalk.red.bold("🔥🔥🔥 CTRL+C DETECTED - DOWNLOAD STARTING! 🔥🔥🔥")
    );
    console.log(chalk.yellow("📊 Preparing download process..."));

    // Show in-browser notification
    try {
      await this.page.evaluate(() => {
        // Create a larger, more visible notification
        const overlay = document.createElement("div");
        overlay.style.cssText = `
                    position: fixed;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    background: rgba(0,0,0,0.8);
                    z-index: 999999;
                    display: flex;
                    justify-content: center;
                    align-items: center;
                `;

        const notification = document.createElement("div");
        notification.style.cssText = `
                    background: linear-gradient(45deg, #ff4444, #ff6666);
                    color: white;
                    padding: 30px 50px;
                    border-radius: 15px;
                    font-size: 24px;
                    font-weight: bold;
                    text-align: center;
                    box-shadow: 0 10px 30px rgba(0,0,0,0.5);
                    animation: pulse 1s infinite;
                `;

        notification.innerHTML = `
                    🔥 DOWNLOAD STARTING! 🔥<br>
                    <div style="font-size: 16px; margin-top: 10px;">
                        Collecting all video links...<br>
                        Please wait...
                    </div>
                `;

        // Add pulse animation
        const style = document.createElement("style");
        style.textContent = `
                    @keyframes pulse {
                        0% { transform: scale(1); }
                        50% { transform: scale(1.05); }
                        100% { transform: scale(1); }
                    }
                `;
        document.head.appendChild(style);

        overlay.appendChild(notification);
        document.body.appendChild(overlay);

        // Remove after 5 seconds
        setTimeout(() => {
          if (overlay.parentNode) {
            overlay.parentNode.removeChild(overlay);
          }
        }, 5000);
      });
    } catch (error) {
      console.log(chalk.yellow("⚠️ Could not show browser notification"));
    }

    // Save collected data
    await this.saveCollectedData();

    // Start actual download process
    await this.downloadVideos();
  }

  async saveCollectedData() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const dataDir = path.join(__dirname, "collected-data");
    await fs.ensureDir(dataDir);

    // Save navigation history
    const navFile = path.join(dataDir, `navigation-${timestamp}.json`);
    await fs.writeJSON(
      navFile,
      {
        navigationHistory: this.navigationHistory,
        collectedAt: new Date().toISOString(),
      },
      { spaces: 2 }
    );

    // Save all collected links
    const linksFile = path.join(dataDir, `links-${timestamp}.json`);
    await fs.writeJSON(
      linksFile,
      {
        allLinks: Array.from(this.collectedLinks),
        videoLinks: Array.from(this.videoLinks),
        totalLinks: this.collectedLinks.size,
        totalVideos: this.videoLinks.size,
        collectedAt: new Date().toISOString(),
      },
      { spaces: 2 }
    );

    // Save as text files too
    const linksTextFile = path.join(dataDir, `all-links-${timestamp}.txt`);
    await fs.writeFile(
      linksTextFile,
      Array.from(this.collectedLinks).join("\n")
    );

    const videosTextFile = path.join(dataDir, `video-links-${timestamp}.txt`);
    await fs.writeFile(videosTextFile, Array.from(this.videoLinks).join("\n"));

    console.log(chalk.green(`📁 Data saved to: ${dataDir}`));
    console.log(
      chalk.blue(`📊 Collected ${this.collectedLinks.size} total links`)
    );
    console.log(chalk.yellow(`🎥 Found ${this.videoLinks.size} video links`));
  }

  async downloadVideos() {
    console.log(chalk.blue("🎬 Starting video download process..."));

    if (this.videoLinks.size === 0) {
      console.log(chalk.red("❌ No video links found to download"));
      return;
    }

    const VideoDownloader = require("./utils/VideoDownloader");
    const downloader = new VideoDownloader();

    for (const videoUrl of this.videoLinks) {
      try {
        console.log(chalk.blue(`⬇️ Downloading: ${videoUrl}`));
        await downloader.downloadVideo(videoUrl, this.page);
      } catch (error) {
        console.log(
          chalk.red(`❌ Failed to download ${videoUrl}: ${error.message}`)
        );
      }
    }

    console.log(chalk.green("✅ Download process completed!"));
  }

  async close() {
    if (this.browser) {
      await this.browser.close();
    }
  }
}

// Main execution
async function main() {
  const collector = new ManualNavigationCollector();

  try {
    await collector.initialize();
    await collector.startCollection();
  } catch (error) {
    console.error(chalk.red("❌ Error:"), error);
  } finally {
    // Don't close automatically - let user control when to close
    console.log(chalk.yellow("🔄 Process completed. Browser remains open."));
    console.log(chalk.white("💡 Close the browser manually when done."));
  }
}

if (require.main === module) {
  main();
}

module.exports = ManualNavigationCollector;
