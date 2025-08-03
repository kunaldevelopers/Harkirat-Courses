/**
 * Enhanced version of the main application with improved utilities
 */

const fs = require("fs-extra");
const path = require("path");
const puppeteer = require("puppeteer");
const axios = require("axios");
const { Command } = require("commander");
const inquirer = require("inquirer");
const chalk = require("chalk");
const ora = require("ora");

// Import utility modules
const VideoUtils = require("./utils/videoUtils");
const {
  ProgressTracker,
  MultiProgressTracker,
  Logger,
} = require("./utils/progressTracker");
const Config = require("./utils/config");

class EnhancedVideoDownloader {
  constructor() {
    this.browser = null;
    this.page = null;
    this.config = new Config();
    this.progressTracker = new MultiProgressTracker();
    this.downloadQueue = [];
    this.activeDownloads = 0;
    this.stats = {
      totalVideos: 0,
      downloadedVideos: 0,
      failedVideos: 0,
      skippedVideos: 0,
    };
  }

  async init() {
    await this.config.init();
    Logger.info("Enhanced Video Downloader initialized");
  }

  async launchBrowser(headless = true) {
    const spinner = ora("Launching browser...").start();
    try {
      this.browser = await puppeteer.launch({
        headless: headless,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-accelerated-2d-canvas",
          "--no-first-run",
          "--no-zygote",
          "--disable-gpu",
        ],
      });

      this.page = await this.browser.newPage();
      await this.page.setUserAgent(this.config.get("userAgent"));
      await this.page.setViewport({ width: 1920, height: 1080 });

      spinner.succeed("Browser launched successfully");
    } catch (error) {
      spinner.fail("Failed to launch browser");
      throw error;
    }
  }

  async manualLogin() {
    Logger.section("Manual Authentication");
    Logger.info("Opening browser for manual login...");

    try {
      // Navigate to login page
      await this.page.goto("https://app.100xdevs.com/signin", {
        waitUntil: "networkidle2",
        timeout: this.config.get("timeout"),
      });

      Logger.info("Please log in manually in the browser window that opened.");
      Logger.info("Press Enter after you have successfully logged in...");

      // Wait for user input
      await new Promise((resolve) => {
        process.stdin.once("data", () => {
          resolve();
        });
      });

      // Check if login was successful by checking current URL
      const currentUrl = this.page.url();
      if (currentUrl.includes("signin") || currentUrl.includes("login")) {
        throw new Error(
          "Still on login page. Please ensure you are logged in before pressing Enter."
        );
      }

      // Save session
      const cookies = await this.page.cookies();
      this.config.setSession("cookies", cookies);
      this.config.setSession("loginTime", Date.now());
      await this.config.saveSession();

      Logger.success("Manual login successful and session saved!");
    } catch (error) {
      throw new Error(`Manual login failed: ${error.message}`);
    }
  }

  async login(email, password) {
    Logger.section("Authentication");
    const spinner = ora("Logging in...").start();

    try {
      await this.page.goto("https://app.100xdevs.com/signin", {
        waitUntil: "networkidle2",
        timeout: this.config.get("timeout"),
      });

      // Wait for and fill email
      await this.page.waitForSelector(
        'input[type="email"], input[name="email"]',
        { timeout: 10000 }
      );
      await this.page.type('input[type="email"], input[name="email"]', email);

      // Wait for and fill password
      await this.page.waitForSelector(
        'input[type="password"], input[name="password"]',
        { timeout: 10000 }
      );
      await this.page.type(
        'input[type="password"], input[name="password"]',
        password
      );

      // Click login button
      await this.page.evaluate(() => {
        // Find submit button or button with login text
        const submitBtn = document.querySelector('button[type="submit"]');
        if (submitBtn) {
          submitBtn.click();
          return;
        }

        // Look for buttons with login-related text
        const buttons = Array.from(document.querySelectorAll("button"));
        const loginBtn = buttons.find(
          (btn) =>
            btn.textContent.toLowerCase().includes("sign in") ||
            btn.textContent.toLowerCase().includes("login") ||
            btn.textContent.toLowerCase().includes("submit")
        );

        if (loginBtn) {
          loginBtn.click();
        } else {
          throw new Error("Login button not found");
        }
      });

      // Wait for navigation after login
      await this.page.waitForNavigation({
        waitUntil: "networkidle2",
        timeout: 30000,
      });

      // Check if login was successful
      const currentUrl = this.page.url();
      if (currentUrl.includes("signin") || currentUrl.includes("login")) {
        throw new Error("Login failed - still on login page");
      }

      // Save session
      const cookies = await this.page.cookies();
      this.config.setSession("cookies", cookies);
      this.config.setSession("loginTime", Date.now());
      await this.config.saveSession();

      spinner.succeed("Login successful");
      Logger.success("Authenticated and session saved");
    } catch (error) {
      spinner.fail("Login failed");
      throw new Error(`Login failed: ${error.message}`);
    }
  }

  async restoreSession() {
    const cookies = this.config.getSession("cookies");
    const loginTime = this.config.getSession("loginTime");

    if (cookies && loginTime) {
      const hoursSinceLogin = (Date.now() - loginTime) / (1000 * 60 * 60);
      if (hoursSinceLogin < 24) {
        // Session valid for 24 hours
        try {
          await this.page.setCookie(...cookies);
          await this.page.goto("https://app.100xdevs.com", {
            waitUntil: "networkidle2",
          });

          // Check if session is still valid
          const currentUrl = this.page.url();
          if (!currentUrl.includes("signin") && !currentUrl.includes("login")) {
            Logger.success("Session restored successfully");
            return true;
          }
        } catch (error) {
          Logger.warning("Session restoration failed:", error.message);
        }
      }
    }

    return false;
  }

  async getCourses() {
    Logger.section("Fetching Week Folders");
    const spinner = ora("Loading course content...").start();

    try {
      // Navigate directly to the main course page
      const courseUrl = "https://app.100xdevs.com/courses/3";
      spinner.text = `Loading course content from ${courseUrl}...`;

      await this.page.goto(courseUrl, {
        waitUntil: "networkidle2",
        timeout: this.config.get("timeout"),
      });

      // Wait for page to load completely
      await this.page.waitForTimeout(3000);

      // Extract week folders from the course page
      const courses = await this.page.evaluate(() => {
        const weekFolders = [];

        // Method 1: Extract from script tags with JSON course data
        const scripts = Array.from(document.querySelectorAll("script"));

        scripts.forEach((script) => {
          const content = script.textContent || "";

          // Look for fullCourseContent data
          if (content.includes("fullCourseContent")) {
            try {
              // Find JSON patterns that contain course data
              const jsonMatches = content.match(
                /fullCourseContent":\[[\s\S]*?\]/g
              );

              if (jsonMatches) {
                jsonMatches.forEach((match) => {
                  try {
                    // Clean up the match to make it valid JSON
                    const cleanMatch = match
                      .replace('fullCourseContent":', "")
                      .replace(/\$D/g, '"')
                      .replace(/\$undefined/g, "null");

                    const courseData = JSON.parse(cleanMatch);

                    if (Array.isArray(courseData)) {
                      courseData.forEach((item) => {
                        if (
                          item.type === "folder" &&
                          item.title &&
                          (item.title.includes("Week") ||
                            item.title.includes("Orientation") ||
                            item.title.includes("Offline"))
                        ) {
                          weekFolders.push({
                            title: item.title,
                            url: `https://app.100xdevs.com/courses/3/week/${item.id}`,
                            id: item.id.toString(),
                            source: "json-data",
                            children: item.children || [],
                          });
                        }
                      });
                    }
                  } catch (e) {
                    // Continue if this specific match fails
                  }
                });
              }
            } catch (e) {
              // Continue if script parsing fails
            }
          }
        });

        // Method 2: Look for React component props or data
        const reactData = document.querySelector(
          'script[type="application/json"]'
        );
        if (reactData) {
          try {
            const data = JSON.parse(reactData.textContent);
            // Look for nested course content
            const findCourseContent = (obj) => {
              if (typeof obj !== "object" || obj === null) return;

              for (const key in obj) {
                if (key === "fullCourseContent" && Array.isArray(obj[key])) {
                  obj[key].forEach((item) => {
                    if (
                      item.type === "folder" &&
                      item.title &&
                      (item.title.includes("Week") ||
                        item.title.includes("Orientation") ||
                        item.title.includes("Offline"))
                    ) {
                      weekFolders.push({
                        title: item.title,
                        url: `https://app.100xdevs.com/courses/3/week/${item.id}`,
                        id: item.id.toString(),
                        source: "react-data",
                        children: item.children || [],
                      });
                    }
                  });
                } else if (typeof obj[key] === "object") {
                  findCourseContent(obj[key]);
                }
              }
            };

            findCourseContent(data);
          } catch (e) {
            // Continue if parsing fails
          }
        }

        // Method 3: Look for window data or global variables
        if (window.__NEXT_DATA__ || window.courseData) {
          const data = window.__NEXT_DATA__ || window.courseData;
          try {
            const findCourseContent = (obj) => {
              if (typeof obj !== "object" || obj === null) return;

              for (const key in obj) {
                if (key === "fullCourseContent" && Array.isArray(obj[key])) {
                  obj[key].forEach((item) => {
                    if (
                      item.type === "folder" &&
                      item.title &&
                      (item.title.includes("Week") ||
                        item.title.includes("Orientation") ||
                        item.title.includes("Offline"))
                    ) {
                      weekFolders.push({
                        title: item.title,
                        url: `https://app.100xdevs.com/courses/3/week/${item.id}`,
                        id: item.id.toString(),
                        source: "window-data",
                        children: item.children || [],
                      });
                    }
                  });
                } else if (typeof obj[key] === "object") {
                  findCourseContent(obj[key]);
                }
              }
            };

            findCourseContent(data);
          } catch (e) {
            // Continue if parsing fails
          }
        }

        // Method 4: Fallback to DOM elements if JSON extraction fails
        if (weekFolders.length === 0) {
          const allElements = Array.from(document.querySelectorAll("*"));
          const weekElements = allElements.filter((el) => {
            const text = el.textContent || "";
            return text.includes("Week ") && text.trim().length < 200;
          });

          weekElements.forEach((element) => {
            const text = element.textContent?.trim();
            if (
              text &&
              (text.startsWith("Week ") ||
                text.includes("Week ") ||
                text.includes("Orientation") ||
                text.includes("Offline"))
            ) {
              const lines = text
                .split("\n")
                .map((line) => line.trim())
                .filter((line) => line);
              let title = lines[0] || text;

              if (title.includes("Week ")) {
                const weekMatch = title.match(/(Week \d+[^0-9]*)/);
                if (weekMatch) {
                  title = weekMatch[1].trim();
                }
              }

              if (
                weekFolders.some((w) => w.title === title) ||
                title.length < 4
              ) {
                return;
              }

              const weekMatch = title.match(/Week (\d+)/);
              let weekUrl = "";
              if (weekMatch) {
                const weekNum = weekMatch[1];
                weekUrl = `https://app.100xdevs.com/courses/3/week-${weekNum}`;
              } else {
                weekUrl = `https://app.100xdevs.com/courses/3/${title
                  .toLowerCase()
                  .replace(/\s+/g, "-")
                  .replace(/[^a-z0-9-]/g, "")}`;
              }

              weekFolders.push({
                title: title,
                url: weekUrl,
                id: title
                  .toLowerCase()
                  .replace(/\s+/g, "-")
                  .replace(/[^a-z0-9-]/g, ""),
                source: "dom-fallback",
                children: [],
              });
            }
          });
        }

        // Remove duplicates and clean up
        const uniqueFolders = [];
        const seenIds = new Set();
        const seenTitles = new Set();

        weekFolders.forEach((folder) => {
          if (folder.title && folder.id) {
            // More robust deduplication using both title and ID
            const normalizedTitle = folder.title
              .toLowerCase()
              .trim()
              .replace(/\s+/g, " ");
            const titleKey = normalizedTitle.replace(/\s*week\s*/g, "");

            if (!seenIds.has(folder.id) && !seenTitles.has(titleKey)) {
              seenIds.add(folder.id);
              seenTitles.add(titleKey);
              uniqueFolders.push(folder);
            }
          }
        });

        // Sort by week number if possible
        uniqueFolders.sort((a, b) => {
          const weekA = a.title.match(/Week (\d+)/)?.[1];
          const weekB = b.title.match(/Week (\d+)/)?.[1];

          if (weekA && weekB) {
            return parseInt(weekA) - parseInt(weekB);
          }

          return a.title.localeCompare(b.title);
        });

        return uniqueFolders;
      });

      if (courses.length === 0) {
        // If still no courses found, let's debug what's on the page
        const pageInfo = await this.page.evaluate(() => {
          return {
            url: window.location.href,
            title: document.title,
            allText: document.body.textContent?.substring(0, 1000),
            weekElements: Array.from(document.querySelectorAll("*"))
              .filter((el) => el.textContent?.includes("Week "))
              .slice(0, 10)
              .map((el) => ({
                tag: el.tagName,
                text: el.textContent?.trim().substring(0, 100),
                href: el.href,
              })),
          };
        });

        spinner.fail("No week folders found");
        Logger.warning("Page info:", pageInfo);
        return [];
      }

      spinner.succeed(`Found ${courses.length} week folders`);

      // Log found courses for debugging
      courses.forEach((course, index) => {
        Logger.info(`${index + 1}. ${course.title}`);
      });

      return courses;
    } catch (error) {
      spinner.fail("Failed to fetch courses");
      throw new Error(`Failed to get courses: ${error.message}`);
    }
  }

  async getVideoUrls(courseUrl) {
    Logger.subsection("Extracting Video URLs");
    const spinner = ora("Analyzing course content...").start();

    try {
      await this.page.goto(courseUrl, {
        waitUntil: "networkidle2",
        timeout: this.config.get("timeout"),
      });

      // Wait for video content to load
      await this.page.waitForTimeout(3000);

      const videos = await this.page.evaluate(() => {
        const videoData = [];

        // Look for video URL patterns, but exclude thumbnails
        const urlPatterns = [
          /https:\/\/[^\/]+\.amazonaws\.com\/[^"'\s]+\.m3u8/g,
          /https:\/\/[^\/]+\.amazonaws\.com\/[^"'\s]+\.mp4/g,
          /https:\/\/appx-recordings\.s3\.ap-south-1\.amazonaws\.com\/[^"'\s]+\.(m3u8|mp4)/g,
        ];

        const pageContent = document.documentElement.outerHTML;

        urlPatterns.forEach((pattern) => {
          const matches = pageContent.match(pattern);
          if (matches) {
            matches.forEach((url) => {
              // Skip thumbnail URLs
              if (
                url.includes("/images/") ||
                url.includes("/thumbnails/") ||
                url.includes("thumbnail") ||
                url.includes(".jpg") ||
                url.includes(".png") ||
                url.includes(".webp")
              ) {
                return;
              }

              // Skip if URL looks like an image
              if (/\.(jpg|jpeg|png|gif|webp|svg)(\?|$)/i.test(url)) {
                return;
              }

              // Extract title from surrounding context
              const urlIndex = pageContent.indexOf(url);
              const beforeUrl = pageContent.substring(
                Math.max(0, urlIndex - 1000),
                urlIndex
              );

              let title = "Unknown Video";

              // Try to find title in various ways with better patterns
              const titlePatterns = [
                /"title":\s*"([^"]+)"/,
                /"video":\s*{[^}]*"title":\s*"([^"]+)"/,
                /"name":\s*"([^"]+)"/,
                /title:\s*"([^"]+)"/,
              ];

              for (const pattern of titlePatterns) {
                const match = beforeUrl.match(pattern);
                if (match && match[1] && match[1].length > 3) {
                  title = match[1];
                  break;
                }
              }

              // If still no good title found, try to extract from surrounding JSON
              if (title === "Unknown Video") {
                const jsonMatch = beforeUrl.match(
                  /{[^}]*"title":\s*"([^"]{5,100})"[^}]*}/
                );
                if (jsonMatch && jsonMatch[1]) {
                  title = jsonMatch[1];
                }
              }

              // Clean up title
              title = title.replace(/\\n/g, " ").replace(/\\/g, "").trim();

              videoData.push({
                title: title,
                url: url,
                format: url.includes(".m3u8") ? "hls" : "mp4",
              });
            });
          }
        });

        // Remove duplicates and invalid entries
        const uniqueVideos = [];
        const seenUrls = new Set();

        videoData.forEach((video) => {
          if (
            !seenUrls.has(video.url) &&
            video.title &&
            video.title !== "Unknown Video" &&
            video.title.length > 2
          ) {
            seenUrls.add(video.url);
            uniqueVideos.push(video);
          }
        });

        return uniqueVideos;
      });

      spinner.succeed(`Found ${videos.length} videos`);
      return videos;
    } catch (error) {
      spinner.fail("Failed to extract video URLs");
      throw new Error(`Failed to extract videos: ${error.message}`);
    }
  }

  async downloadVideo(video, courseTitle, outputDir) {
    const sanitizedTitle = VideoUtils.sanitizeFilename(video.title);
    const extension = video.format === "hls" ? "mp4" : "mp4";
    const outputPath = path.join(outputDir, `${sanitizedTitle}.${extension}`);

    // Check if already downloaded
    if (this.config.get("skipExisting") && (await fs.pathExists(outputPath))) {
      const validation = await VideoUtils.validateDownload(outputPath);
      if (validation.valid) {
        Logger.info(`Skipping existing: ${sanitizedTitle}`);
        this.stats.skippedVideos++;
        return { success: true, skipped: true };
      }
    }

    const trackerId = `${courseTitle}-${sanitizedTitle}`;
    const tracker = this.progressTracker.addTracker(trackerId, sanitizedTitle);

    try {
      if (video.format === "hls") {
        return await this.downloadHLSVideo(video, outputPath, tracker);
      } else {
        return await this.downloadDirectVideo(video, outputPath, tracker);
      }
    } catch (error) {
      this.progressTracker.errorTracker(trackerId, error.message);
      this.stats.failedVideos++;
      return { success: false, error: error.message };
    }
  }

  async downloadHLSVideo(video, outputPath, tracker) {
    try {
      tracker.update(10);

      // Parse M3U8 playlist
      const segments = await VideoUtils.parseM3U8(video.url);
      tracker.update(20);

      if (segments.length === 0) {
        throw new Error("No segments found in HLS playlist");
      }

      // Download segments
      const tempDir = path.join(
        path.dirname(outputPath),
        ".temp",
        path.basename(outputPath, ".mp4")
      );
      await fs.ensureDir(tempDir);

      const segmentFiles = await VideoUtils.downloadHLSSegments(
        segments,
        tempDir,
        video.title,
        (progress) => tracker.update(20 + progress * 0.6)
      );

      tracker.update(80);

      // Merge segments
      await VideoUtils.mergeSegments(segmentFiles, outputPath);
      tracker.update(90);

      // Clean up temp directory
      await fs.remove(tempDir);
      tracker.update(100);

      this.progressTracker.completeTracker(tracker.title);
      this.stats.downloadedVideos++;

      // Add to history
      this.config.addToHistory({
        title: video.title,
        videoUrl: video.url,
        outputPath: outputPath,
        format: "hls",
        status: "completed",
      });

      return { success: true };
    } catch (error) {
      throw new Error(`HLS download failed: ${error.message}`);
    }
  }

  async downloadDirectVideo(video, outputPath, tracker) {
    try {
      await VideoUtils.downloadWithProgress(
        video.url,
        outputPath,
        video.title,
        (progress, downloaded, total) => {
          tracker.update(progress, downloaded, total);
        }
      );

      this.progressTracker.completeTracker(tracker.title);
      this.stats.downloadedVideos++;

      // Add to history
      this.config.addToHistory({
        title: video.title,
        videoUrl: video.url,
        outputPath: outputPath,
        format: "mp4",
        status: "completed",
      });

      return { success: true };
    } catch (error) {
      throw new Error(`Direct download failed: ${error.message}`);
    }
  }

  async downloadCourse(course) {
    Logger.section(`Downloading Course: ${course.title}`);

    const courseDir = path.join(
      this.config.get("downloadPath"),
      VideoUtils.sanitizeFilename(course.title)
    );

    await fs.ensureDir(courseDir);

    try {
      const videos = await this.getVideoUrls(course.url);
      this.stats.totalVideos += videos.length;

      if (videos.length === 0) {
        Logger.warning("No videos found in this course");
        return;
      }

      Logger.info(`Starting download of ${videos.length} videos`);

      // Download videos with concurrency control
      const maxConcurrent = this.config.get("maxConcurrentDownloads");
      const downloadPromises = [];

      for (let i = 0; i < videos.length; i += maxConcurrent) {
        const batch = videos.slice(i, i + maxConcurrent);

        const batchPromises = batch.map((video) =>
          this.downloadVideo(video, course.title, courseDir).catch((error) => ({
            success: false,
            error: error.message,
          }))
        );

        const results = await Promise.all(batchPromises);
        downloadPromises.push(...results);

        // Small delay between batches
        if (i + maxConcurrent < videos.length) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
      }

      // Wait for all downloads to complete
      await Promise.all(downloadPromises);

      Logger.success(`Course download completed: ${course.title}`);
    } catch (error) {
      Logger.error(`Course download failed: ${error.message}`);
      throw error;
    }
  }

  async downloadAllCourses() {
    try {
      const courses = await this.getCourses();

      if (courses.length === 0) {
        Logger.warning("No courses found");
        return;
      }

      Logger.info(`Found ${courses.length} courses to download`);

      for (const course of courses) {
        try {
          await this.downloadCourse(course);
        } catch (error) {
          Logger.error(
            `Failed to download course ${course.title}:`,
            error.message
          );
          continue;
        }

        // Short pause between courses
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }

      this.printStats();
    } catch (error) {
      Logger.error("Failed to download courses:", error.message);
      throw error;
    }
  }

  printStats() {
    Logger.section("Download Statistics");
    console.log(chalk.cyan(`Total Videos: ${this.stats.totalVideos}`));
    console.log(chalk.green(`Downloaded: ${this.stats.downloadedVideos}`));
    console.log(chalk.yellow(`Skipped: ${this.stats.skippedVideos}`));
    console.log(chalk.red(`Failed: ${this.stats.failedVideos}`));

    const successRate =
      this.stats.totalVideos > 0
        ? (
            (this.stats.downloadedVideos / this.stats.totalVideos) *
            100
          ).toFixed(1)
        : 0;
    console.log(chalk.blue(`Success Rate: ${successRate}%`));
  }

  async cleanup() {
    if (this.browser) {
      await this.browser.close();
    }

    // Save final state
    await this.config.saveConfig();
    await this.config.saveSession();
    await this.config.saveDownloadHistory();
  }
}

// CLI Setup
const program = new Command();

program
  .name("100xdevs-downloader")
  .description("Enhanced video downloader for 100xDevs platform")
  .version("2.0.0");

program
  .command("download")
  .description("Download videos from courses")
  .option("-e, --email <email>", "email for login")
  .option("-p, --password <password>", "password for login")
  .option("-c, --course <url>", "specific course URL to download")
  .option("-o, --output <path>", "output directory")
  .option("--headless", "run browser in headless mode")
  .option("--manual-login", "use manual login (open browser for you to log in)")
  .action(async (options) => {
    const downloader = new EnhancedVideoDownloader();

    try {
      await downloader.init();

      // Determine headless mode
      const headlessMode = options.headless || !options.manualLogin;
      await downloader.launchBrowser(headlessMode);

      // Get credentials (only needed for automatic login)
      let email = options.email;
      let password = options.password;

      if (!options.manualLogin) {
        if (!email || !password) {
          // Try to read from data.txt
          const dataPath = path.join(process.cwd(), "data.txt");
          if (await fs.pathExists(dataPath)) {
            const data = await fs.readFile(dataPath, "utf-8");
            const lines = data.trim().split("\n");
            email = email || lines[0]?.trim();
            password = password || lines[1]?.trim();
          }
        }

        if (!email || !password) {
          const answers = await inquirer.prompt([
            {
              type: "input",
              name: "email",
              message: "Enter your email:",
              when: !email,
            },
            {
              type: "password",
              name: "password",
              message: "Enter your password:",
              when: !password,
            },
          ]);

          email = email || answers.email;
          password = password || answers.password;
        }
      }

      // Set output directory if provided
      if (options.output) {
        downloader.config.set("downloadPath", path.resolve(options.output));
      }

      // Try to restore session first
      const sessionRestored = await downloader.restoreSession();
      if (!sessionRestored) {
        if (options.manualLogin) {
          // Use manual login mode
          await downloader.manualLogin();
        } else {
          // Use automatic login with credentials
          if (!email || !password) {
            Logger.error(
              "Email and password are required for automatic login. Use --manual-login for manual login."
            );
            process.exit(1);
          }
          await downloader.login(email, password);
        }
      }

      if (options.course) {
        // Download specific course
        const course = {
          title: path.basename(options.course),
          url: options.course,
        };
        await downloader.downloadCourse(course);
      } else {
        // Download all courses
        await downloader.downloadAllCourses();
      }
    } catch (error) {
      Logger.error("Download failed:", error.message);
      process.exit(1);
    } finally {
      await downloader.cleanup();
    }
  });

program
  .command("debug")
  .description("Debug current page content and structure")
  .option("--manual-login", "use manual login to access page")
  .action(async (options) => {
    const downloader = new EnhancedVideoDownloader();

    try {
      await downloader.init();
      const headlessMode = !options.manualLogin;
      await downloader.launchBrowser(headlessMode);

      // Try to restore session or login manually
      const sessionRestored = await downloader.restoreSession();
      if (!sessionRestored && options.manualLogin) {
        await downloader.manualLogin();
      } else if (!sessionRestored) {
        Logger.error(
          "No saved session found. Use --manual-login to login first."
        );
        process.exit(1);
      }

      // Debug page content
      await downloader.page.goto("https://app.100xdevs.com", {
        waitUntil: "networkidle2",
        timeout: 30000,
      });

      const pageInfo = await downloader.page.evaluate(() => {
        return {
          url: window.location.href,
          title: document.title,
          allLinks: Array.from(document.querySelectorAll("a[href]")).map(
            (a) => ({
              href: a.href,
              text: a.textContent?.trim().substring(0, 100),
              classes: a.className,
            })
          ),
          courseLikeElements: Array.from(document.querySelectorAll("*"))
            .filter(
              (el) =>
                el.textContent?.toLowerCase().includes("course") ||
                el.textContent?.toLowerCase().includes("cohort") ||
                (typeof el.className === "string" &&
                  el.className.toLowerCase().includes("course")) ||
                (typeof el.className === "string" &&
                  el.className.toLowerCase().includes("cohort"))
            )
            .slice(0, 20)
            .map((el) => ({
              tag: el.tagName,
              text: el.textContent?.trim().substring(0, 100),
              classes: typeof el.className === "string" ? el.className : "",
              href: el.href,
            })),
        };
      });

      console.log("\n=== PAGE DEBUG INFO ===");
      console.log("URL:", pageInfo.url);
      console.log("Title:", pageInfo.title);
      console.log("\n=== ALL LINKS (first 20) ===");
      pageInfo.allLinks.slice(0, 20).forEach((link, i) => {
        console.log(`${i + 1}. ${link.text} -> ${link.href}`);
      });
      console.log("\n=== COURSE-LIKE ELEMENTS ===");
      pageInfo.courseLikeElements.forEach((el, i) => {
        console.log(`${i + 1}. [${el.tag}] ${el.text} (${el.classes})`);
        if (el.href) console.log(`   -> ${el.href}`);
      });
    } catch (error) {
      Logger.error("Debug failed:", error.message);
      process.exit(1);
    } finally {
      await downloader.cleanup();
    }
  });

program
  .command("config")
  .description("Manage configuration")
  .option("--set <key=value>", "set configuration value")
  .option("--get <key>", "get configuration value")
  .option("--list", "list all configuration")
  .option("--reset", "reset to default configuration")
  .action(async (options) => {
    const config = new Config();
    await config.init();

    if (options.set) {
      const [key, value] = options.set.split("=");
      config.set(key, value);
      await config.saveConfig();
      console.log(`Set ${key} = ${value}`);
    } else if (options.get) {
      const value = config.get(options.get);
      console.log(`${options.get} = ${value}`);
    } else if (options.list) {
      console.log(JSON.stringify(config.config, null, 2));
    } else if (options.reset) {
      await config.reset();
      console.log("Configuration reset to defaults");
    }
  });

program
  .command("history")
  .description("View download history")
  .option("-l, --limit <number>", "limit number of results", "20")
  .option("--clear", "clear download history")
  .option("--stats", "show download statistics")
  .action(async (options) => {
    const config = new Config();
    await config.init();

    if (options.clear) {
      config.clearHistory();
      await config.saveDownloadHistory();
      console.log("Download history cleared");
    } else if (options.stats) {
      const stats = config.getStats();
      console.log(JSON.stringify(stats, null, 2));
    } else {
      const history = config.getDownloadHistory(parseInt(options.limit));
      console.log(JSON.stringify(history, null, 2));
    }
  });

if (require.main === module) {
  program.parse();
}

module.exports = EnhancedVideoDownloader;
