#!/usr/bin/env node

const EnhancedVideoDownloader = require("./enhanced-downloader");
const { Logger } = require("./utils/progressTracker");

async function simplifiedDownloader() {
  const downloader = new EnhancedVideoDownloader();

  try {
    await downloader.init();
    await downloader.launchBrowser(false); // Non-headless

    // Try to restore session
    const sessionRestored = await downloader.restoreSession();
    if (!sessionRestored) {
      await downloader.manualLogin();
    }

    Logger.info("🎯 Starting simplified course download process");

    // Go directly to the course page
    Logger.info("📖 Navigating to course page...");
    await downloader.page.goto("https://app.100xdevs.com/courses/3", {
      waitUntil: "networkidle2",
      timeout: 30000,
    });

    // Wait for content to load
    await downloader.page.waitForTimeout(5000);

    Logger.info("🔍 Extracting all video URLs from the main course page...");

    // Extract ALL video URLs from the entire course page
    const allVideos = await downloader.page.evaluate(() => {
      const videoData = [];
      const seenUrls = new Set();

      // Get the entire page content
      const pageContent = document.documentElement.outerHTML;

      // Look for all video patterns
      const patterns = [
        /https:\/\/appx-recordings\.s3\.ap-south-1\.amazonaws\.com\/[^"'\s]+\.m3u8/g,
        /https:\/\/[^\/]*\.amazonaws\.com\/[^"'\s]+\.m3u8/g,
        /https:\/\/appx-recordings\.s3\.ap-south-1\.amazonaws\.com\/[^"'\s]+\.mp4/g,
      ];

      patterns.forEach((pattern) => {
        const matches = pageContent.match(pattern) || [];
        matches.forEach((url) => {
          if (seenUrls.has(url)) return;
          seenUrls.add(url);

          // Skip thumbnails and images
          if (
            url.includes("/images/") ||
            url.includes("/thumbnails/") ||
            url.includes(".jpg") ||
            url.includes(".png")
          ) {
            return;
          }

          // Try to find associated title
          const urlIndex = pageContent.indexOf(url);
          const contextBefore = pageContent.substring(
            Math.max(0, urlIndex - 1500),
            urlIndex
          );

          let title = "Unknown Video";
          let weekFolder = "Unknown Week";

          // Look for title patterns
          const titleMatches = contextBefore.match(/"title":\s*"([^"]+)"/g);
          if (titleMatches && titleMatches.length > 0) {
            // Get the last title before the URL (most likely to be the video title)
            const lastTitle =
              titleMatches[titleMatches.length - 1].match(
                /"title":\s*"([^"]+)"/
              );
            if (lastTitle) {
              title = lastTitle[1];
            }
          }

          // Look for week/folder context
          const folderMatches = contextBefore.match(
            /"type":\s*"folder"[^}]*"title":\s*"([^"]*Week[^"]*)"/g
          );
          if (folderMatches && folderMatches.length > 0) {
            const lastFolder =
              folderMatches[folderMatches.length - 1].match(
                /"title":\s*"([^"]+)"/
              );
            if (lastFolder) {
              weekFolder = lastFolder[1];
            }
          }

          videoData.push({
            title: title.replace(/\\n/g, " ").replace(/\\/g, "").trim(),
            url: url,
            format: url.includes(".m3u8") ? "hls" : "mp4",
            weekFolder: weekFolder,
            source: "main-page-extraction",
          });
        });
      });

      return videoData.filter(
        (v) => v.title !== "Unknown Video" && v.title.length > 3
      );
    });

    Logger.success(
      `🎬 Found ${allVideos.length} total videos across all weeks`
    );

    if (allVideos.length === 0) {
      Logger.warning(
        "⚠️  No videos found. The course page might be loading differently."
      );
      return;
    }

    // Group videos by week
    const videosByWeek = {};
    allVideos.forEach((video) => {
      if (!videosByWeek[video.weekFolder]) {
        videosByWeek[video.weekFolder] = [];
      }
      videosByWeek[video.weekFolder].push(video);
    });

    Logger.info(
      `📁 Videos grouped into ${Object.keys(videosByWeek).length} week folders:`
    );
    Object.keys(videosByWeek).forEach((week) => {
      Logger.info(`   ${week}: ${videosByWeek[week].length} videos`);
    });

    // Ask user which week to download
    console.log("\n" + "=".repeat(60));
    console.log("Available weeks to download:");
    const weekList = Object.keys(videosByWeek);
    weekList.forEach((week, index) => {
      console.log(
        `${index + 1}. ${week} (${videosByWeek[week].length} videos)`
      );
    });
    console.log(`${weekList.length + 1}. Download ALL weeks`);
    console.log("=".repeat(60));
    console.log(
      "Enter the number of the week you want to download (or press Enter for Week 1):"
    );

    // Wait for user input
    const choice = await new Promise((resolve) => {
      process.stdin.once("data", (data) => {
        const input = data.toString().trim();
        const choice = parseInt(input) || 1;
        resolve(choice);
      });
    });

    if (choice === weekList.length + 1) {
      // Download all weeks
      Logger.info("🚀 Starting download of ALL weeks...");

      for (const [weekFolder, videos] of Object.entries(videosByWeek)) {
        await downloadWeekVideos(downloader, weekFolder, videos);
      }
    } else if (choice >= 1 && choice <= weekList.length) {
      // Download specific week
      const selectedWeek = weekList[choice - 1];
      const selectedVideos = videosByWeek[selectedWeek];

      Logger.info(`🚀 Starting download of ${selectedWeek}...`);
      await downloadWeekVideos(downloader, selectedWeek, selectedVideos);
    } else {
      Logger.error("❌ Invalid choice");
    }
  } catch (error) {
    Logger.error("❌ Download failed:", error.message);
    console.error(error);
  } finally {
    await downloader.cleanup();
  }
}

async function downloadWeekVideos(downloader, weekFolder, videos) {
  Logger.section(`Downloading: ${weekFolder}`);
  Logger.info(`📹 ${videos.length} videos to download`);

  // Create week directory
  const fs = require("fs-extra");
  const path = require("path");
  const outputDir = path.join(
    downloader.config.get("downloadPath"),
    weekFolder.replace(/[^a-zA-Z0-9\s-]/g, "")
  );
  await fs.ensureDir(outputDir);

  // Download each video
  for (let i = 0; i < videos.length; i++) {
    const video = videos[i];
    Logger.info(`📥 Downloading (${i + 1}/${videos.length}): ${video.title}`);

    try {
      const result = await downloader.downloadVideo(
        video,
        weekFolder,
        outputDir
      );
      if (result.success) {
        if (result.skipped) {
          Logger.info(`⏭️  Skipped: ${video.title}`);
        } else {
          Logger.success(`✅ Downloaded: ${video.title}`);
        }
      } else {
        Logger.error(`❌ Failed: ${video.title} - ${result.error}`);
      }
    } catch (error) {
      Logger.error(`💥 Error downloading ${video.title}:`, error.message);
    }

    // Small pause between downloads
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  Logger.success(`🎉 Completed: ${weekFolder}`);
}

simplifiedDownloader();
