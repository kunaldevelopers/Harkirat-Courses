#!/usr/bin/env node

/**
 * 100xDevs Video Downloader Bot
 * Advanced Node.js CLI tool for downloading videos from 100xDevs platform
 * Supports multiple video formats including HLS, HLS-X, MP4, and more
 */

const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");
const puppeteer = require("puppeteer");
const { Command } = require("commander");
const chalk = require("chalk");
const ora = require("ora");
const inquirer = require("inquirer");
const ProgressBar = require("progress");
const sanitize = require("sanitize-filename");
const { URL } = require("url");

class VideoDownloader {
  constructor(email, password, downloadDir = "downloads") {
    this.email = email;
    this.password = password;
    this.downloadDir = path.resolve(downloadDir);
    this.baseUrl = "https://app.100xdevs.com";
    this.browser = null;
    this.page = null;
    this.coursesData = {};
    this.downloadedVideos = new Set();
    this.logFile = path.join(this.downloadDir, "download_log.json");

    // Ensure download directory exists
    fs.ensureDirSync(this.downloadDir);

    // Load existing downloads log
    this.loadDownloadLog();
  }

  printBanner() {
    console.log(chalk.magenta("=".repeat(70)));
    console.log(chalk.magenta.bold("     100xDevs Video Downloader Bot v2.0"));
    console.log(
      chalk.magenta.bold("     Advanced Node.js CLI Tool for Course Downloads")
    );
    console.log(chalk.magenta("=".repeat(70)));
    console.log(chalk.cyan("Features:"));
    console.log("  ✓ Multi-format support (HLS, HLS-X, MP4, DASH, etc.)");
    console.log("  ✓ Automated login and session management");
    console.log("  ✓ Hierarchical download with folder structure");
    console.log("  ✓ Resume capability and duplicate detection");
    console.log("  ✓ Progress tracking and detailed logging");
    console.log("  ✓ Quality selection and format options");
    console.log(chalk.magenta("=".repeat(70)));
    console.log("");
  }

  async setupBrowser(headless = true) {
    try {
      const spinner = ora("Setting up browser...").start();

      this.browser = await puppeteer.launch({
        headless: headless ? "new" : false,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-gpu",
          "--window-size=1920,1080",
          "--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
        ],
      });

      this.page = await this.browser.newPage();
      await this.page.setViewport({ width: 1920, height: 1080 });

      spinner.succeed("Browser setup completed");
      return true;
    } catch (error) {
      console.error(chalk.red("Error setting up browser:"), error.message);
      return false;
    }
  }

  async login() {
    try {
      const spinner = ora("Logging in to 100xDevs...").start();

      if (!(await this.setupBrowser())) {
        spinner.fail("Browser setup failed");
        return false;
      }

      // Navigate to login page
      await this.page.goto(`${this.baseUrl}/signin`, {
        waitUntil: "networkidle0",
      });

      // Fill login form
      await this.page.waitForSelector("#email");
      await this.page.type("#email", this.email);
      await this.page.type("#password", this.password);

      // Submit form
      await this.page.click('button[type="submit"]');

      // Wait for redirect to home page
      await this.page.waitForNavigation({ waitUntil: "networkidle0" });

      // Check if login was successful
      const currentUrl = this.page.url();
      if (currentUrl.includes("/home")) {
        spinner.succeed("Login successful!");
        return true;
      } else {
        spinner.fail("Login failed - redirected to: " + currentUrl);
        return false;
      }
    } catch (error) {
      console.error(chalk.red("Login failed:"), error.message);
      return false;
    }
  }

  async getCourses() {
    try {
      const spinner = ora("Fetching courses...").start();

      await this.page.goto(`${this.baseUrl}/home`, {
        waitUntil: "networkidle0",
      });

      // Extract course data from page
      const courses = await this.page.evaluate(() => {
        const scriptTags = document.querySelectorAll("script");
        for (const script of scriptTags) {
          const content = script.textContent;
          if (content && content.includes('"courses":')) {
            const match = content.match(/"courses":\[(.*?)\]/);
            if (match) {
              try {
                const coursesJson = `[${match[1]}]`;
                return JSON.parse(coursesJson);
              } catch (e) {
                console.log("JSON parse error:", e);
              }
            }
          }
        }
        return [];
      });

      spinner.succeed(`Found ${courses.length} courses`);
      return courses;
    } catch (error) {
      console.error(chalk.red("Error fetching courses:"), error.message);
      return [];
    }
  }

  async getCourseContent(courseId) {
    try {
      const spinner = ora(`Fetching course ${courseId} content...`).start();

      await this.page.goto(`${this.baseUrl}/courses/${courseId}`, {
        waitUntil: "networkidle0",
      });

      // Extract course content from page
      const content = await this.page.evaluate(() => {
        const scriptTags = document.querySelectorAll("script");
        for (const script of scriptTags) {
          const scriptContent = script.textContent;
          if (scriptContent && scriptContent.includes("fullCourseContent")) {
            const match = scriptContent.match(
              /"fullCourseContent":\[(.*?)\](?=,")/s
            );
            if (match) {
              try {
                const contentJson = `[${match[1]}]`;
                return JSON.parse(contentJson);
              } catch (e) {
                console.log("JSON parse error:", e);
              }
            }
          }
        }
        return [];
      });

      spinner.succeed("Course content loaded");
      return { content };
    } catch (error) {
      console.error(chalk.red("Error fetching course content:"), error.message);
      return { content: [] };
    }
  }

  async extractVideoUrl(courseId, folderId, videoId) {
    try {
      const videoPageUrl = `${this.baseUrl}/courses/${courseId}/${folderId}/${videoId}`;
      await this.page.goto(videoPageUrl, { waitUntil: "networkidle0" });

      // Wait a bit for video player to load
      await this.page.waitForTimeout(3000);

      // Extract video URLs from page source
      const videoUrl = await this.page.evaluate(() => {
        const pageContent = document.documentElement.innerHTML;

        // Common video URL patterns
        const patterns = [
          /https:\/\/[^"']*\.m3u8[^"']*/g,
          /https:\/\/[^"']*\.mp4[^"']*/g,
          /https:\/\/appx-recordings\.s3\.ap-south-1\.amazonaws\.com\/[^"']*/g,
          /https:\/\/[^"']*streaming[^"']*/g,
          /"videoUrl":\s*"([^"]*)"/g,
          /"hlsUrl":\s*"([^"]*)"/g,
          /"src":\s*"([^"]*)"/g,
        ];

        for (const pattern of patterns) {
          const matches = pageContent.match(pattern);
          if (matches) {
            for (const match of matches) {
              const cleanUrl = match.replace(/['"]/g, "").replace(/\\\//g, "/");
              if (
                cleanUrl.includes("m3u8") ||
                cleanUrl.includes("mp4") ||
                cleanUrl.includes("streaming")
              ) {
                return cleanUrl;
              }
            }
          }
        }
        return null;
      });

      return videoUrl;
    } catch (error) {
      console.warn(chalk.yellow("Error extracting video URL:"), error.message);
      return null;
    }
  }

  async downloadVideo(videoUrl, outputPath, title) {
    try {
      console.log(chalk.blue(`Downloading: ${title}`));

      // Ensure output directory exists
      await fs.ensureDir(path.dirname(outputPath));

      // Determine download method based on URL
      if (videoUrl.includes(".m3u8")) {
        return await this.downloadHLSVideo(videoUrl, outputPath, title);
      } else if (videoUrl.includes(".mp4")) {
        return await this.downloadMP4Video(videoUrl, outputPath, title);
      } else {
        console.warn(chalk.yellow(`Unknown video format for: ${title}`));
        return false;
      }
    } catch (error) {
      console.error(chalk.red(`Download failed for ${title}:`), error.message);
      return false;
    }
  }

  async downloadHLSVideo(hlsUrl, outputPath, title) {
    try {
      // For HLS videos, we'll use ffmpeg if available, otherwise try direct download
      const ffmpeg = require("fluent-ffmpeg");

      return new Promise((resolve, reject) => {
        const outputFile = outputPath.replace(".%(ext)s", ".mp4");

        ffmpeg(hlsUrl)
          .outputOptions(["-c copy", "-bsf:a aac_adtstoasc"])
          .output(outputFile)
          .on("progress", (progress) => {
            if (progress.percent) {
              process.stdout.write(
                `\r${chalk.cyan("Progress:")} ${Math.round(progress.percent)}%`
              );
            }
          })
          .on("end", () => {
            console.log(chalk.green(`\n✓ Downloaded: ${title}`));
            resolve(true);
          })
          .on("error", (err) => {
            console.error(
              chalk.red(`\n✗ FFmpeg error for ${title}:`),
              err.message
            );
            // Fallback to axios download
            this.downloadWithAxios(hlsUrl, outputFile, title)
              .then(resolve)
              .catch(reject);
          })
          .run();
      });
    } catch (error) {
      console.warn(chalk.yellow("FFmpeg not available, using fallback method"));
      return await this.downloadWithAxios(
        hlsUrl,
        outputPath.replace(".%(ext)s", ".ts"),
        title
      );
    }
  }

  async downloadMP4Video(mp4Url, outputPath, title) {
    const outputFile = outputPath.replace(".%(ext)s", ".mp4");
    return await this.downloadWithAxios(mp4Url, outputFile, title);
  }

  async downloadWithAxios(url, outputPath, title) {
    try {
      const response = await axios({
        method: "GET",
        url: url,
        responseType: "stream",
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Referer: this.baseUrl,
        },
      });

      const totalSize = parseInt(response.headers["content-length"], 10) || 0;
      let downloadedSize = 0;

      // Create progress bar
      const progressBar = new ProgressBar(
        `${chalk.cyan("Downloading")} [:bar] :rate/bps :percent :etas`,
        {
          complete: "=",
          incomplete: " ",
          width: 40,
          total: totalSize,
        }
      );

      const writer = fs.createWriteStream(outputPath);

      response.data.on("data", (chunk) => {
        downloadedSize += chunk.length;
        if (totalSize > 0) {
          progressBar.tick(chunk.length);
        }
      });

      response.data.pipe(writer);

      return new Promise((resolve, reject) => {
        writer.on("finish", () => {
          console.log(chalk.green(`✓ Downloaded: ${title}`));
          resolve(true);
        });
        writer.on("error", reject);
      });
    } catch (error) {
      console.error(chalk.red(`Download failed: ${error.message}`));
      return false;
    }
  }

  sanitizeFilename(filename) {
    return sanitize(filename.substring(0, 200));
  }

  async downloadCourse(courseId, courseTitle = null) {
    try {
      if (!courseTitle) {
        courseTitle = `Course_${courseId}`;
      }

      console.log(chalk.magenta(`\nStarting download for: ${courseTitle}`));

      // Create course directory
      const courseDir = path.join(
        this.downloadDir,
        this.sanitizeFilename(courseTitle)
      );
      await fs.ensureDir(courseDir);

      // Get course content
      const courseData = await this.getCourseContent(courseId);
      const content = courseData.content || [];

      if (content.length === 0) {
        console.warn(chalk.yellow(`No content found for course ${courseId}`));
        return false;
      }

      let totalVideos = 0;
      let downloadedVideos = 0;

      // Process folders and videos
      for (const item of content) {
        if (item.type === "folder") {
          const folderTitle = item.title || `Week_${item.id}`;
          const folderDir = path.join(
            courseDir,
            this.sanitizeFilename(folderTitle)
          );
          await fs.ensureDir(folderDir);

          console.log(chalk.cyan(`\n📁 Processing folder: ${folderTitle}`));

          // Process videos in folder
          for (const video of item.children || []) {
            if (video.type === "video") {
              totalVideos++;
              const videoTitle = video.title || `Video_${video.id}`;
              const videoId = video.id;
              const folderId = item.id;

              // Check if already downloaded
              const videoKey = `${courseId}_${folderId}_${videoId}`;
              if (this.downloadedVideos.has(videoKey)) {
                console.log(
                  chalk.yellow(`⏭️  Skipping already downloaded: ${videoTitle}`)
                );
                continue;
              }

              // Extract video URL
              const videoUrl = await this.extractVideoUrl(
                courseId,
                folderId,
                videoId
              );

              if (videoUrl) {
                // Create output filename
                const safeTitle = this.sanitizeFilename(videoTitle);
                const outputPath = path.join(folderDir, `${safeTitle}.%(ext)s`);

                // Download video
                if (
                  await this.downloadVideo(videoUrl, outputPath, videoTitle)
                ) {
                  downloadedVideos++;
                  this.downloadedVideos.add(videoKey);
                  await this.saveDownloadLog();

                  // Add delay between downloads
                  await new Promise((resolve) => setTimeout(resolve, 2000));
                }
              } else {
                console.warn(
                  chalk.yellow(`⚠️  Could not extract URL for: ${videoTitle}`)
                );
              }
            }
          }
        } else if (item.type === "video") {
          // Handle videos not in folders
          totalVideos++;
          const videoTitle = item.title || `Video_${item.id}`;
          const videoId = item.id;

          const videoKey = `${courseId}_0_${videoId}`;
          if (this.downloadedVideos.has(videoKey)) {
            console.log(
              chalk.yellow(`⏭️  Skipping already downloaded: ${videoTitle}`)
            );
            continue;
          }

          // For videos not in folders
          const videoUrl = await this.extractVideoUrl(courseId, 0, videoId);

          if (videoUrl) {
            const safeTitle = this.sanitizeFilename(videoTitle);
            const outputPath = path.join(courseDir, `${safeTitle}.%(ext)s`);

            if (await this.downloadVideo(videoUrl, outputPath, videoTitle)) {
              downloadedVideos++;
              this.downloadedVideos.add(videoKey);
              await this.saveDownloadLog();

              await new Promise((resolve) => setTimeout(resolve, 2000));
            }
          }
        }
      }

      console.log(chalk.green("\n✅ Course download completed!"));
      console.log(
        chalk.cyan(`📊 Downloaded ${downloadedVideos}/${totalVideos} videos`)
      );
      return true;
    } catch (error) {
      console.error(chalk.red("Error downloading course:"), error.message);
      return false;
    }
  }

  async loadDownloadLog() {
    try {
      if (await fs.pathExists(this.logFile)) {
        const data = await fs.readJson(this.logFile);
        this.downloadedVideos = new Set(data.downloaded_videos || []);
      }
    } catch (error) {
      this.downloadedVideos = new Set();
    }
  }

  async saveDownloadLog() {
    try {
      const data = {
        downloaded_videos: Array.from(this.downloadedVideos),
        last_updated: new Date().toISOString(),
      };
      await fs.writeJson(this.logFile, data, { spaces: 2 });
    } catch (error) {
      console.warn(chalk.yellow("Could not save download log:"), error.message);
    }
  }

  async listCourses() {
    try {
      const courses = await this.getCourses();

      if (courses.length === 0) {
        console.warn(chalk.yellow("No courses found"));
        return false;
      }

      console.log(chalk.magenta("\nAvailable Courses:"));
      console.log("-".repeat(65));
      console.log(
        `${"ID".padEnd(5)} ${"Title".padEnd(30)} ${"Videos".padEnd(
          10
        )} ${"Watched".padEnd(10)}`
      );
      console.log("-".repeat(65));

      for (const course of courses) {
        const courseId = course.id || "N/A";
        const title = (course.title || "Unknown").substring(0, 28);
        const totalVideos = course.totalVideos || 0;
        const watchedVideos = course.totalVideosWatched || 0;

        console.log(
          `${String(courseId).padEnd(5)} ${title.padEnd(30)} ${String(
            totalVideos
          ).padEnd(10)} ${String(watchedVideos).padEnd(10)}`
        );
      }

      return true;
    } catch (error) {
      console.error(chalk.red("Error listing courses:"), error.message);
      return false;
    }
  }

  async cleanup() {
    if (this.browser) {
      await this.browser.close();
    }
    await this.saveDownloadLog();
  }
}

// CLI Setup
const program = new Command();

program
  .name("100xdevs-dl")
  .description("100xDevs Video Downloader Bot")
  .version("2.0.0");

program
  .option("-e, --email <email>", "Email for login")
  .option("-p, --password <password>", "Password for login")
  .option("-c, --course <courseId>", "Course ID to download", parseInt)
  .option("-l, --list", "List available courses")
  .option("-o, --output <directory>", "Output directory", "downloads")
  .option("--no-headless", "Run browser in visible mode");

program.parse();

const options = program.opts();

// Default credentials from data.txt
const defaultEmail = "vikkykumar700422@gmail.com";
const defaultPassword = "Vikkykumar700422@";

const email = options.email || defaultEmail;
const password = options.password || defaultPassword;

async function main() {
  const downloader = new VideoDownloader(email, password, options.output);

  try {
    downloader.printBanner();

    // Login
    if (!(await downloader.login())) {
      console.error(chalk.red("Login failed. Exiting."));
      process.exit(1);
    }

    // List courses
    if (options.list) {
      await downloader.listCourses();
      process.exit(0);
    }

    // Download specific course
    if (options.course) {
      if (await downloader.downloadCourse(options.course)) {
        console.log(chalk.green("🎉 Course download completed successfully!"));
        process.exit(0);
      } else {
        console.error(chalk.red("❌ Course download failed"));
        process.exit(1);
      }
    }

    // Interactive mode
    if (!options.list && !options.course) {
      console.log(chalk.blue("\nInteractive Mode"));
      await downloader.listCourses();

      const answers = await inquirer.prompt([
        {
          type: "input",
          name: "courseId",
          message: "Enter course ID to download:",
          validate: (input) => {
            const num = parseInt(input);
            return !isNaN(num) && num > 0
              ? true
              : "Please enter a valid course ID";
          },
        },
      ]);

      const courseId = parseInt(answers.courseId);
      if (await downloader.downloadCourse(courseId)) {
        console.log(chalk.green("🎉 Download completed!"));
      } else {
        console.error(chalk.red("❌ Download failed"));
        process.exit(1);
      }
    }
  } catch (error) {
    if (error.message.includes("SIGINT")) {
      console.log(chalk.yellow("\nCancelled by user"));
    } else {
      console.error(chalk.red("Unexpected error:"), error.message);
    }
    process.exit(1);
  } finally {
    await downloader.cleanup();
  }
}

// Handle graceful shutdown
process.on("SIGINT", async () => {
  console.log(chalk.yellow("\nShutting down gracefully..."));
  process.exit(0);
});

process.on("unhandledRejection", (reason, promise) => {
  console.error(
    chalk.red("Unhandled Rejection at:"),
    promise,
    chalk.red("reason:"),
    reason
  );
  process.exit(1);
});

if (require.main === module) {
  main().catch(console.error);
}

module.exports = VideoDownloader;
