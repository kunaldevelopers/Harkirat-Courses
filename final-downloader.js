#!/usr/bin/env node

/**
 * Final working video downloader for 100xDevs courses
 * This version combines the successful week detection with practical video downloading
 */

const EnhancedVideoDownloader = require("./enhanced-downloader");
const { Logger } = require("./utils/progressTracker");
const path = require("path");
const fs = require("fs-extra");

async function finalDownloader() {
  const downloader = new EnhancedVideoDownloader();

  try {
    await downloader.init();
    await downloader.launchBrowser(false); // Non-headless for user interaction

    // Authentication
    const sessionRestored = await downloader.restoreSession();
    if (!sessionRestored) {
      Logger.info("🔐 Please log in manually...");
      await downloader.manualLogin();
    }

    Logger.section("100xDevs Course Video Downloader");
    Logger.info("🎯 Successfully authenticated!");
    Logger.info("📚 Loading course structure...");

    // Use the successful getCourses method that worked before
    const weeks = await downloader.getCourses();

    if (weeks.length === 0) {
      Logger.error(
        "❌ No weeks found. Please check your access to the course."
      );
      return;
    }

    // Remove duplicates more intelligently
    const uniqueWeeks = [];
    const seenTitles = new Set();

    weeks.forEach((week) => {
      const normalizedTitle = week.title
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
      // Remove duplicates like "Week 1 Week" and "Week 1"
      const cleanTitle = normalizedTitle.replace(/\s+week\s*$/, "");

      if (!seenTitles.has(cleanTitle)) {
        seenTitles.add(cleanTitle);
        uniqueWeeks.push({
          ...week,
          cleanTitle: week.title.replace(/\s+Week\s*$/i, "").trim(),
        });
      }
    });

    Logger.success(`📁 Found ${uniqueWeeks.length} unique weeks`);

    // Show available weeks
    console.log("\n" + "=".repeat(70));
    console.log("📚 Available Weeks to Download:");
    console.log("=".repeat(70));

    uniqueWeeks.slice(0, 20).forEach((week, index) => {
      // Show first 20
      console.log(`${(index + 1).toString().padStart(2)}. ${week.cleanTitle}`);
    });

    if (uniqueWeeks.length > 20) {
      console.log(`... and ${uniqueWeeks.length - 20} more weeks`);
    }

    console.log(`${uniqueWeeks.length + 1}. Download ALL weeks`);
    console.log("=".repeat(70));

    // Get user choice
    console.log("Enter your choice:");
    console.log("- Week number (1-" + uniqueWeeks.length + ")");
    console.log("- Range (e.g., 1-5 for weeks 1 through 5)");
    console.log("- Multiple weeks (e.g., 1,3,5 for weeks 1, 3, and 5)");
    console.log("- " + (uniqueWeeks.length + 1) + " for ALL weeks");
    console.log("- Enter to download Week 1 only");
    console.log("");
    process.stdout.write("Your choice: ");

    const choice = await getUserInput();
    const selectedWeeks = parseUserChoice(choice, uniqueWeeks);

    if (selectedWeeks.length === 0) {
      Logger.error("❌ Invalid choice or no weeks selected.");
      return;
    }

    Logger.info(`🚀 Starting download of ${selectedWeeks.length} week(s)...`);

    // Download selected weeks
    for (let i = 0; i < selectedWeeks.length; i++) {
      const week = selectedWeeks[i];
      Logger.section(
        `Downloading Week ${i + 1}/${selectedWeeks.length}: ${week.cleanTitle}`
      );

      try {
        await downloadWeek(downloader, week);
        Logger.success(`✅ Completed: ${week.cleanTitle}`);
      } catch (error) {
        Logger.error(
          `❌ Failed to download ${week.cleanTitle}: ${error.message}`
        );
      }

      // Pause between weeks
      if (i < selectedWeeks.length - 1) {
        Logger.info("⏸️  Pausing 3 seconds before next week...");
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }

    Logger.section("Download Summary");
    Logger.success(`🎉 Completed downloading ${selectedWeeks.length} week(s)!`);
    Logger.info(`📁 Files saved to: ${downloader.config.get("downloadPath")}`);
  } catch (error) {
    Logger.error("💥 Download failed:", error.message);
    console.error(error);
  } finally {
    await downloader.cleanup();
  }
}

async function downloadWeek(downloader, week) {
  Logger.info(`🔍 Analyzing: ${week.cleanTitle}`);

  // Create output directory
  const safeTitle = week.cleanTitle.replace(/[<>:"/\\|?*]/g, "_");
  const outputDir = path.join(downloader.config.get("downloadPath"), safeTitle);
  await fs.ensureDir(outputDir);

  try {
    // Instead of going to individual week URLs, extract videos from the main course page
    // since the JSON data is embedded there
    await downloader.page.goto("https://app.100xdevs.com/courses/3", {
      waitUntil: "networkidle2",
      timeout: 30000,
    });

    await downloader.page.waitForTimeout(3000);

    // Extract videos specifically for this week from the course page JSON data
    const videos = await downloader.page.evaluate((weekId) => {
      const videoData = [];

      // Look for course data in scripts
      const scripts = Array.from(document.querySelectorAll("script"));

      scripts.forEach((script) => {
        const content = script.textContent || "";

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
                  let cleanMatch = match.replace('fullCourseContent":', "");
                  // Fix common JSON issues
                  cleanMatch = cleanMatch.replace(/\$D/g, '"');
                  cleanMatch = cleanMatch.replace(/\$undefined/g, "null");
                  cleanMatch = cleanMatch.replace(/\\n/g, " ");
                  cleanMatch = cleanMatch.replace(/\\\\/g, "\\");

                  const courseData = JSON.parse(cleanMatch);

                  if (Array.isArray(courseData)) {
                    // Find the specific week folder
                    const weekFolder = courseData.find(
                      (item) =>
                        item.type === "folder" &&
                        item.id.toString() === weekId.toString()
                    );

                    if (weekFolder && weekFolder.children) {
                      weekFolder.children.forEach((child) => {
                        if (child.type === "video" && child.title) {
                          // Look for video URLs in the child object
                          const videoUrl = findVideoUrl(JSON.stringify(child));

                          if (videoUrl) {
                            videoData.push({
                              title: child.title
                                .replace(/\\n/g, " ")
                                .replace(/\\/g, "")
                                .trim(),
                              url: videoUrl,
                              format: videoUrl.includes(".m3u8")
                                ? "hls"
                                : "mp4",
                              id: child.id,
                            });
                          }
                        }
                      });
                    }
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

      // Helper function to find video URLs in JSON content
      function findVideoUrl(jsonStr) {
        const patterns = [
          /https:\/\/appx-recordings\.s3\.ap-south-1\.amazonaws\.com\/[^"'\s]+\.m3u8/g,
          /https:\/\/[^\/]*\.amazonaws\.com\/[^"'\s]+\.m3u8/g,
          /https:\/\/appx-recordings\.s3\.ap-south-1\.amazonaws\.com\/[^"'\s]+\.mp4/g,
        ];

        for (const pattern of patterns) {
          const matches = jsonStr.match(pattern);
          if (matches && matches.length > 0) {
            // Return the first non-thumbnail URL
            for (const url of matches) {
              if (
                !url.includes("/images/") &&
                !url.includes("/thumbnails/") &&
                !url.includes(".jpg") &&
                !url.includes(".png")
              ) {
                return url;
              }
            }
          }
        }
        return null;
      }

      // If no videos found in JSON, try to extract from page content for this week
      if (videoData.length === 0) {
        const pageContent = document.documentElement.outerHTML;
        const patterns = [
          /https:\/\/appx-recordings\.s3\.ap-south-1\.amazonaws\.com\/[^"'\s]+\.m3u8/g,
          /https:\/\/[^\/]*\.amazonaws\.com\/[^"'\s]+\.m3u8/g,
          /https:\/\/appx-recordings\.s3\.ap-south-1\.amazonaws\.com\/[^"'\s]+\.mp4/g,
        ];

        const foundUrls = new Set();

        patterns.forEach((pattern) => {
          const matches = pageContent.match(pattern) || [];
          matches.forEach((url) => {
            if (
              !url.includes("/images/") &&
              !url.includes("/thumbnails/") &&
              !url.includes(".jpg") &&
              !url.includes(".png") &&
              !foundUrls.has(url)
            ) {
              foundUrls.add(url);

              // Try to find title for this URL
              const urlIndex = pageContent.indexOf(url);
              const contextBefore = pageContent.substring(
                Math.max(0, urlIndex - 1000),
                urlIndex
              );

              let title = "Video";
              const titleMatch = contextBefore.match(/"title":\s*"([^"]+)"/);
              if (titleMatch && titleMatch[1]) {
                title = titleMatch[1];
              }

              videoData.push({
                title: title.replace(/\\n/g, " ").replace(/\\/g, "").trim(),
                url: url,
                format: url.includes(".m3u8") ? "hls" : "mp4",
                source: "page-extraction",
              });
            }
          });
        });
      }

      return videoData.filter((v) => v.title && v.title.length > 1);
    }, week.id);

    if (videos.length === 0) {
      Logger.warning(`⚠️  No videos found in ${week.cleanTitle}`);
      Logger.info(`💡 Tip: Week ID: ${week.id}, URL: ${week.url}`);
      return;
    }

    Logger.info(`📹 Found ${videos.length} videos in ${week.cleanTitle}`);

    // Download each video
    for (let i = 0; i < videos.length; i++) {
      const video = videos[i];
      Logger.info(`📥 Downloading (${i + 1}/${videos.length}): ${video.title}`);

      try {
        const result = await downloader.downloadVideo(
          video,
          week.cleanTitle,
          outputDir
        );

        if (result.success) {
          if (result.skipped) {
            Logger.info(`⏭️  Already exists: ${video.title}`);
          } else {
            Logger.success(`✅ Downloaded: ${video.title}`);
          }
        } else {
          Logger.error(`❌ Failed: ${video.title} - ${result.error}`);
        }
      } catch (error) {
        Logger.error(`💥 Error: ${video.title} - ${error.message}`);
      }

      // Small pause between videos
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  } catch (error) {
    throw new Error(`Failed to process week: ${error.message}`);
  }
}

function parseUserChoice(choice, weeks) {
  const trimmed = choice.trim();

  // Default to week 1 if empty
  if (!trimmed) {
    return weeks.slice(0, 1);
  }

  // All weeks
  if (trimmed === (weeks.length + 1).toString()) {
    return weeks;
  }

  // Single number
  if (/^\d+$/.test(trimmed)) {
    const num = parseInt(trimmed);
    if (num >= 1 && num <= weeks.length) {
      return [weeks[num - 1]];
    }
    return [];
  }

  // Range (e.g., "1-5")
  if (/^\d+-\d+$/.test(trimmed)) {
    const [start, end] = trimmed.split("-").map((n) => parseInt(n));
    if (start >= 1 && end <= weeks.length && start <= end) {
      return weeks.slice(start - 1, end);
    }
    return [];
  }

  // Multiple (e.g., "1,3,5")
  if (/^[\d,\s]+$/.test(trimmed)) {
    const numbers = trimmed
      .split(",")
      .map((n) => parseInt(n.trim()))
      .filter((n) => n >= 1 && n <= weeks.length);
    return numbers.map((n) => weeks[n - 1]);
  }

  return [];
}

function getUserInput() {
  return new Promise((resolve) => {
    process.stdin.once("data", (data) => {
      resolve(data.toString().trim());
    });
  });
}

// Run the downloader
if (require.main === module) {
  finalDownloader();
}

module.exports = finalDownloader;
