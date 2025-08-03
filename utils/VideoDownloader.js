const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");
const chalk = require("chalk");

class VideoDownloader {
  constructor() {
    this.downloadDir = path.join(process.cwd(), "100xDevs-Downloads");
    this.activeDownloads = new Set();
    this.downloadHistory = [];
  }

  async downloadVideo(videoUrl, page) {
    if (this.activeDownloads.has(videoUrl)) {
      console.log(chalk.yellow(`⏳ Already downloading: ${videoUrl}`));
      return;
    }

    this.activeDownloads.add(videoUrl);

    try {
      // Ensure download directory exists
      await fs.ensureDir(this.downloadDir);

      // Get video info and cookies from the page
      const cookies = await page.cookies();
      const cookieString = cookies
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");

      // Extract filename from URL
      const filename = this.extractFilename(videoUrl);
      const filepath = path.join(this.downloadDir, filename);

      console.log(chalk.blue(`📥 Starting download: ${filename}`));

      if (videoUrl.includes(".m3u8")) {
        // HLS stream download
        await this.downloadHLS(videoUrl, filepath, cookieString);
      } else {
        // Direct video download
        await this.downloadDirect(videoUrl, filepath, cookieString);
      }

      this.downloadHistory.push({
        url: videoUrl,
        filename: filename,
        downloadedAt: new Date().toISOString(),
        success: true,
      });

      console.log(chalk.green(`✅ Downloaded: ${filename}`));
    } catch (error) {
      console.log(chalk.red(`❌ Download failed: ${error.message}`));

      this.downloadHistory.push({
        url: videoUrl,
        filename: this.extractFilename(videoUrl),
        downloadedAt: new Date().toISOString(),
        success: false,
        error: error.message,
      });
    } finally {
      this.activeDownloads.delete(videoUrl);
    }
  }

  extractFilename(url) {
    // Extract meaningful filename from URL
    let filename = path.basename(url.split("?")[0]);

    if (!filename || filename === "/") {
      // Generate filename from URL path
      const urlPath = new URL(url).pathname;
      const parts = urlPath.split("/").filter((p) => p.length > 0);
      filename = parts.length > 0 ? parts[parts.length - 1] : "video";
    }

    // Ensure it has an extension
    if (!path.extname(filename)) {
      if (url.includes(".m3u8")) {
        filename += ".m3u8";
      } else {
        filename += ".mp4";
      }
    }

    // Sanitize filename
    filename = filename.replace(/[<>:"/\\|?*]/g, "_");

    return filename;
  }

  async downloadDirect(url, filepath, cookieString) {
    const response = await axios({
      method: "GET",
      url: url,
      responseType: "stream",
      headers: {
        Cookie: cookieString,
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
        Referer: "https://app.100xdevs.com/",
      },
      timeout: 30000,
    });

    const writer = fs.createWriteStream(filepath);
    response.data.pipe(writer);

    return new Promise((resolve, reject) => {
      writer.on("finish", resolve);
      writer.on("error", reject);
    });
  }

  async downloadHLS(url, filepath, cookieString) {
    // For HLS downloads, we'll use a different approach
    // First, let's save the m3u8 file and analyze it

    try {
      const response = await axios({
        method: "GET",
        url: url,
        headers: {
          Cookie: cookieString,
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Referer: "https://app.100xdevs.com/",
        },
      });

      // Save the m3u8 playlist
      const m3u8Content = response.data;
      await fs.writeFile(filepath, m3u8Content);

      console.log(
        chalk.blue(`📋 Saved HLS playlist: ${path.basename(filepath)}`)
      );

      // Extract segment URLs from m3u8
      const segments = this.parseM3U8(m3u8Content, url);

      if (segments.length > 0) {
        console.log(chalk.yellow(`🔗 Found ${segments.length} video segments`));

        // Create segments directory
        const segmentsDir = filepath.replace(".m3u8", "_segments");
        await fs.ensureDir(segmentsDir);

        // Download all segments
        for (let i = 0; i < segments.length; i++) {
          const segmentUrl = segments[i];
          const segmentPath = path.join(
            segmentsDir,
            `segment_${i.toString().padStart(4, "0")}.ts`
          );

          try {
            await this.downloadDirect(segmentUrl, segmentPath, cookieString);
            console.log(chalk.green(`✅ Segment ${i + 1}/${segments.length}`));
          } catch (error) {
            console.log(
              chalk.red(`❌ Failed segment ${i + 1}: ${error.message}`)
            );
          }
        }
      }
    } catch (error) {
      throw new Error(`HLS download failed: ${error.message}`);
    }
  }

  parseM3U8(content, baseUrl) {
    const lines = content.split("\n");
    const segments = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith("#")) {
        // This is a segment URL
        let segmentUrl = trimmed;

        // Handle relative URLs
        if (!segmentUrl.startsWith("http")) {
          const base = new URL(baseUrl);
          segmentUrl = new URL(segmentUrl, base.origin + base.pathname).href;
        }

        segments.push(segmentUrl);
      }
    }

    return segments;
  }

  async saveDownloadHistory() {
    const historyFile = path.join(this.downloadDir, "download-history.json");
    await fs.writeJSON(
      historyFile,
      {
        downloads: this.downloadHistory,
        totalDownloads: this.downloadHistory.length,
        successfulDownloads: this.downloadHistory.filter((d) => d.success)
          .length,
        lastUpdated: new Date().toISOString(),
      },
      { spaces: 2 }
    );
  }
}

module.exports = VideoDownloader;
