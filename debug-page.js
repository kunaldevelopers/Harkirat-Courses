#!/usr/bin/env node

const EnhancedVideoDownloader = require("./enhanced-downloader");
const { Logger } = require("./utils/progressTracker");

async function debugPage() {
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

    // Go to the main course page first
    await downloader.page.goto("https://app.100xdevs.com/courses/3", {
      waitUntil: "networkidle2",
      timeout: 30000,
    });

    await downloader.page.waitForTimeout(3000);

    // Debug what's on the main course page
    const pageInfo = await downloader.page.evaluate(() => {
      // Look for course data in scripts
      const scripts = Array.from(document.querySelectorAll("script"));
      let courseData = null;

      scripts.forEach((script) => {
        const content = script.textContent || "";
        if (content.includes("fullCourseContent")) {
          // Try to extract the first few course items
          const match = content.match(/fullCourseContent":\[([^\]]{0,2000})/);
          if (match) {
            courseData = match[1].substring(0, 1000); // First 1000 chars
          }
        }
      });

      return {
        url: window.location.href,
        title: document.title,
        hasCourseData: !!courseData,
        courseDataSample: courseData,
        allLinks: Array.from(document.querySelectorAll("a[href]"))
          .slice(0, 10)
          .map((a) => ({
            href: a.href,
            text: a.textContent?.trim().substring(0, 50),
          })),
      };
    });

    console.log("\n=== PAGE DEBUG INFO ===");
    console.log("URL:", pageInfo.url);
    console.log("Title:", pageInfo.title);
    console.log("Has Course Data:", pageInfo.hasCourseData);
    console.log("Course Data Sample:", pageInfo.courseDataSample);
    console.log("\n=== LINKS ===");
    pageInfo.allLinks.forEach((link, i) => {
      console.log(`${i + 1}. ${link.text} -> ${link.href}`);
    });
  } catch (error) {
    Logger.error("Debug failed:", error.message);
    console.error(error);
  } finally {
    await downloader.cleanup();
  }
}

debugPage();
