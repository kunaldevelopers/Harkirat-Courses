/**
 * Video utilities for handling different video formats
 */

const fs = require("fs-extra");
const path = require("path");
const axios = require("axios");
const chalk = require("chalk");

class VideoUtils {
  static async detectVideoFormat(url) {
    try {
      if (url.includes(".m3u8")) return "hls";
      if (url.includes(".mp4")) return "mp4";
      if (url.includes(".mpd")) return "dash";
      if (url.includes(".webm")) return "webm";
      if (url.includes(".flv")) return "flv";

      // Try to detect from headers
      const response = await axios.head(url);
      const contentType = response.headers["content-type"];

      if (contentType.includes("application/vnd.apple.mpegurl")) return "hls";
      if (contentType.includes("video/mp4")) return "mp4";
      if (contentType.includes("application/dash+xml")) return "dash";

      return "unknown";
    } catch (error) {
      console.warn(
        chalk.yellow("Could not detect video format:"),
        error.message
      );
      return "unknown";
    }
  }

  static async downloadWithProgress(url, outputPath, title, onProgress) {
    try {
      const response = await axios({
        method: "GET",
        url: url,
        responseType: "stream",
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Referer: "https://app.100xdevs.com",
        },
      });

      const totalSize = parseInt(response.headers["content-length"], 10) || 0;
      let downloadedSize = 0;

      // Ensure output directory exists
      await fs.ensureDir(path.dirname(outputPath));
      const writer = fs.createWriteStream(outputPath);

      response.data.on("data", (chunk) => {
        downloadedSize += chunk.length;
        if (onProgress && totalSize > 0) {
          const progress = (downloadedSize / totalSize) * 100;
          onProgress(progress, downloadedSize, totalSize);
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
      throw new Error(`Download failed: ${error.message}`);
    }
  }

  static formatBytes(bytes) {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  }

  static formatDuration(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, "0")}:${secs
        .toString()
        .padStart(2, "0")}`;
    }
    return `${minutes}:${secs.toString().padStart(2, "0")}`;
  }

  static async parseM3U8(m3u8Url) {
    try {
      const response = await axios.get(m3u8Url);
      const content = response.data;

      const segments = [];
      const lines = content.split("\n");

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line && !line.startsWith("#")) {
          // This is a segment URL
          const segmentUrl = new URL(line, m3u8Url).toString();
          segments.push(segmentUrl);
        }
      }

      return segments;
    } catch (error) {
      throw new Error(`Failed to parse M3U8: ${error.message}`);
    }
  }

  static async downloadHLSSegments(segments, outputDir, title, onProgress) {
    try {
      await fs.ensureDir(outputDir);
      const segmentFiles = [];

      for (let i = 0; i < segments.length; i++) {
        const segment = segments[i];
        const segmentFile = path.join(
          outputDir,
          `segment_${i.toString().padStart(4, "0")}.ts`
        );

        await this.downloadWithProgress(
          segment,
          segmentFile,
          `${title} - Segment ${i + 1}/${segments.length}`
        );
        segmentFiles.push(segmentFile);

        if (onProgress) {
          onProgress(((i + 1) / segments.length) * 100);
        }
      }

      return segmentFiles;
    } catch (error) {
      throw new Error(`Failed to download HLS segments: ${error.message}`);
    }
  }

  static async mergeSegments(segmentFiles, outputPath) {
    try {
      const ffmpeg = require("fluent-ffmpeg");

      return new Promise((resolve, reject) => {
        const concatFile = path.join(path.dirname(outputPath), "concat.txt");
        const concatContent = segmentFiles
          .map((file) => `file '${file}'`)
          .join("\n");

        fs.writeFileSync(concatFile, concatContent);

        ffmpeg()
          .input(concatFile)
          .inputOptions(["-f", "concat", "-safe", "0"])
          .outputOptions(["-c", "copy"])
          .output(outputPath)
          .on("end", () => {
            // Clean up
            fs.removeSync(concatFile);
            segmentFiles.forEach((file) => fs.removeSync(file));
            resolve(true);
          })
          .on("error", reject)
          .run();
      });
    } catch (error) {
      throw new Error(`Failed to merge segments: ${error.message}`);
    }
  }

  static async getVideoInfo(url) {
    try {
      // Try to get video information
      const ytdl = require("ytdl-core");

      if (ytdl.validateURL(url)) {
        const info = await ytdl.getInfo(url);
        return {
          title: info.videoDetails.title,
          duration: parseInt(info.videoDetails.lengthSeconds),
          formats: info.formats,
        };
      }

      return null;
    } catch (error) {
      return null;
    }
  }

  static sanitizeFilename(filename) {
    // Remove invalid characters for filesystem
    return filename
      .replace(/[<>:"/\\|?*]/g, "_")
      .replace(/\s+/g, " ")
      .trim()
      .substring(0, 200);
  }

  static async validateDownload(filePath, expectedSize = null) {
    try {
      if (!(await fs.pathExists(filePath))) {
        return { valid: false, reason: "File does not exist" };
      }

      const stats = await fs.stat(filePath);

      if (stats.size === 0) {
        return { valid: false, reason: "File is empty" };
      }

      if (
        expectedSize &&
        Math.abs(stats.size - expectedSize) > expectedSize * 0.1
      ) {
        return { valid: false, reason: "File size mismatch" };
      }

      return { valid: true, size: stats.size };
    } catch (error) {
      return { valid: false, reason: error.message };
    }
  }
}

module.exports = VideoUtils;
