#!/usr/bin/env node

const EnhancedVideoDownloader = require("./enhanced-downloader");
const { Logger } = require("./utils/progressTracker");

async function testSingleWeek() {
  const downloader = new EnhancedVideoDownloader();

  try {
    await downloader.init();
    await downloader.launchBrowser(false); // Non-headless for debugging

    // Try to restore session
    const sessionRestored = await downloader.restoreSession();
    if (!sessionRestored) {
      Logger.error(
        "No session found. Please run the main downloader with --manual-login first"
      );
      process.exit(1);
    }

    // Test with a specific week URL
    const testCourse = {
      title: "Week 1",
      url: "https://app.100xdevs.com/courses/3/week/6", // Week 1 has ID 6 from the JSON
      id: "6",
    };

    Logger.info(`Testing download for: ${testCourse.title}`);
    Logger.info(`URL: ${testCourse.url}`);

    // Try to download this specific course
    await downloader.downloadCourse(testCourse);

    Logger.success("Test completed successfully!");
  } catch (error) {
    Logger.error("Test failed:", error.message);
    console.error(error);
  } finally {
    await downloader.cleanup();
  }
}

testSingleWeek();
