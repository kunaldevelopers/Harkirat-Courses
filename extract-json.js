#!/usr/bin/env node

const EnhancedVideoDownloader = require("./enhanced-downloader");
const { Logger } = require("./utils/progressTracker");

async function extractFromJSON() {
  const downloader = new EnhancedVideoDownloader();

  try {
    await downloader.init();
    await downloader.launchBrowser(false);

    const sessionRestored = await downloader.restoreSession();
    if (!sessionRestored) {
      await downloader.manualLogin();
    }

    Logger.info("🎯 Navigating to course page and extracting JSON data...");

    await downloader.page.goto("https://app.100xdevs.com/courses/3", {
      waitUntil: "networkidle2",
      timeout: 30000,
    });

    await downloader.page.waitForTimeout(5000);

    // Try to extract course data from JavaScript/React
    const courseData = await downloader.page.evaluate(() => {
      const results = {
        foundData: false,
        weeks: [],
        videos: [],
        rawData: null,
      };

      // Method 1: Look for React data
      if (window.__NEXT_DATA__) {
        try {
          const findCourseContent = (obj) => {
            if (typeof obj !== "object" || obj === null) return null;

            for (const key in obj) {
              if (key === "fullCourseContent" && Array.isArray(obj[key])) {
                return obj[key];
              } else if (typeof obj[key] === "object") {
                const found = findCourseContent(obj[key]);
                if (found) return found;
              }
            }
            return null;
          };

          const courseContent = findCourseContent(window.__NEXT_DATA__);
          if (courseContent) {
            results.foundData = true;
            results.rawData = courseContent;

            courseContent.forEach((item) => {
              if (item.type === "folder") {
                results.weeks.push({
                  id: item.id,
                  title: item.title,
                  children: item.children || [],
                });

                // Extract videos from this week
                if (item.children) {
                  item.children.forEach((child) => {
                    if (child.type === "video") {
                      results.videos.push({
                        id: child.id,
                        title: child.title,
                        weekTitle: item.title,
                        weekId: item.id,
                        parentId: child.parentId,
                      });
                    }
                  });
                }
              }
            });
          }
        } catch (e) {
          console.log("Error parsing __NEXT_DATA__:", e.message);
        }
      }

      // Method 2: Look for course data in scripts
      if (!results.foundData) {
        const scripts = Array.from(document.querySelectorAll("script"));

        for (const script of scripts) {
          const content = script.textContent || "";

          if (content.includes("fullCourseContent")) {
            try {
              // Try to find the course data pattern
              const match = content.match(/fullCourseContent":\[[\s\S]*?\]/);
              if (match) {
                results.rawData = match[0];
                results.foundData = true;

                // Try to parse it as JSON (with some cleanup)
                const jsonStr = match[0]
                  .replace('fullCourseContent":', "")
                  .replace(/\$D/g, '"')
                  .replace(/\$undefined/g, "null");

                try {
                  const parsed = JSON.parse(jsonStr);
                  if (Array.isArray(parsed)) {
                    parsed.forEach((item) => {
                      if (item.type === "folder") {
                        results.weeks.push({
                          id: item.id,
                          title: item.title,
                          children: item.children || [],
                        });

                        if (item.children) {
                          item.children.forEach((child) => {
                            if (child.type === "video") {
                              results.videos.push({
                                id: child.id,
                                title: child.title,
                                weekTitle: item.title,
                                weekId: item.id,
                                parentId: child.parentId,
                              });
                            }
                          });
                        }
                      }
                    });
                  }
                } catch (parseError) {
                  console.log("JSON parse error:", parseError.message);
                }
                break;
              }
            } catch (e) {
              console.log("Script parsing error:", e.message);
            }
          }
        }
      }

      return results;
    });

    console.log("\n=== COURSE DATA EXTRACTION RESULTS ===");
    console.log("Found Data:", courseData.foundData);
    console.log("Weeks Found:", courseData.weeks.length);
    console.log("Videos Found:", courseData.videos.length);

    if (courseData.weeks.length > 0) {
      console.log("\n=== WEEKS ===");
      courseData.weeks.slice(0, 10).forEach((week, i) => {
        console.log(
          `${i + 1}. [ID: ${week.id}] ${week.title} (${
            week.children.length
          } items)`
        );
      });
    }

    if (courseData.videos.length > 0) {
      console.log("\n=== VIDEOS (First 10) ===");
      courseData.videos.slice(0, 10).forEach((video, i) => {
        console.log(`${i + 1}. [${video.weekTitle}] ${video.title}`);
      });
    }

    if (courseData.rawData && typeof courseData.rawData === "string") {
      console.log("\n=== RAW DATA SAMPLE ===");
      console.log(courseData.rawData.substring(0, 500) + "...");
    }
  } catch (error) {
    Logger.error("❌ Extraction failed:", error.message);
    console.error(error);
  } finally {
    await downloader.cleanup();
  }
}

extractFromJSON();
