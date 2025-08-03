/**
 * Configuration manager for the video downloader
 */

const fs = require("fs-extra");
const path = require("path");
const os = require("os");

class Config {
  constructor() {
    this.configDir = path.join(os.homedir(), ".100xdevs-downloader");
    this.configFile = path.join(this.configDir, "config.json");
    this.sessionFile = path.join(this.configDir, "session.json");
    this.downloadHistoryFile = path.join(this.configDir, "downloads.json");

    this.defaultConfig = {
      downloadPath: path.join(os.homedir(), "Downloads", "100xDevs"),
      maxConcurrentDownloads: 3,
      retryAttempts: 3,
      timeout: 30000,
      videoQuality: "best",
      audioQuality: "best",
      downloadSubtitles: true,
      createCourseDirectories: true,
      skipExisting: true,
      videoFormats: ["mp4", "hls", "dash"],
      ffmpegPath: "ffmpeg",
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    };

    this.config = { ...this.defaultConfig };
    this.session = {};
    this.downloadHistory = [];
  }

  async init() {
    try {
      await fs.ensureDir(this.configDir);
      await this.loadConfig();
      await this.loadSession();
      await this.loadDownloadHistory();
    } catch (error) {
      console.warn("Failed to initialize config:", error.message);
    }
  }

  async loadConfig() {
    try {
      if (await fs.pathExists(this.configFile)) {
        const savedConfig = await fs.readJson(this.configFile);
        this.config = { ...this.defaultConfig, ...savedConfig };
      }
    } catch (error) {
      console.warn("Failed to load config, using defaults:", error.message);
    }
  }

  async saveConfig() {
    try {
      await fs.writeJson(this.configFile, this.config, { spaces: 2 });
    } catch (error) {
      console.error("Failed to save config:", error.message);
    }
  }

  async loadSession() {
    try {
      if (await fs.pathExists(this.sessionFile)) {
        this.session = await fs.readJson(this.sessionFile);
      }
    } catch (error) {
      console.warn("Failed to load session:", error.message);
      this.session = {};
    }
  }

  async saveSession() {
    try {
      await fs.writeJson(this.sessionFile, this.session, { spaces: 2 });
    } catch (error) {
      console.error("Failed to save session:", error.message);
    }
  }

  async loadDownloadHistory() {
    try {
      if (await fs.pathExists(this.downloadHistoryFile)) {
        this.downloadHistory = await fs.readJson(this.downloadHistoryFile);
      }
    } catch (error) {
      console.warn("Failed to load download history:", error.message);
      this.downloadHistory = [];
    }
  }

  async saveDownloadHistory() {
    try {
      await fs.writeJson(this.downloadHistoryFile, this.downloadHistory, {
        spaces: 2,
      });
    } catch (error) {
      console.error("Failed to save download history:", error.message);
    }
  }

  get(key) {
    return this.config[key];
  }

  set(key, value) {
    this.config[key] = value;
  }

  getSession(key) {
    return this.session[key];
  }

  setSession(key, value) {
    this.session[key] = value;
  }

  addToHistory(download) {
    const historyEntry = {
      ...download,
      timestamp: new Date().toISOString(),
      id: Date.now().toString(),
    };

    this.downloadHistory.push(historyEntry);

    // Keep only last 1000 downloads
    if (this.downloadHistory.length > 1000) {
      this.downloadHistory = this.downloadHistory.slice(-1000);
    }
  }

  isDownloaded(videoUrl, courseName) {
    return this.downloadHistory.some(
      (entry) => entry.videoUrl === videoUrl && entry.courseName === courseName
    );
  }

  getDownloadHistory(limit = 50) {
    return this.downloadHistory.slice(-limit).reverse();
  }

  clearHistory() {
    this.downloadHistory = [];
  }

  clearSession() {
    this.session = {};
  }

  async reset() {
    this.config = { ...this.defaultConfig };
    this.session = {};
    this.downloadHistory = [];

    try {
      await fs.remove(this.configDir);
      await this.init();
    } catch (error) {
      console.error("Failed to reset config:", error.message);
    }
  }

  validate() {
    const errors = [];

    if (!this.config.downloadPath) {
      errors.push("Download path is required");
    }

    if (
      this.config.maxConcurrentDownloads < 1 ||
      this.config.maxConcurrentDownloads > 10
    ) {
      errors.push("Max concurrent downloads must be between 1 and 10");
    }

    if (this.config.retryAttempts < 0 || this.config.retryAttempts > 10) {
      errors.push("Retry attempts must be between 0 and 10");
    }

    if (this.config.timeout < 5000 || this.config.timeout > 300000) {
      errors.push("Timeout must be between 5 and 300 seconds");
    }

    return errors;
  }

  export() {
    return {
      config: this.config,
      downloadHistory: this.downloadHistory,
    };
  }

  async import(data) {
    if (data.config) {
      this.config = { ...this.defaultConfig, ...data.config };
      await this.saveConfig();
    }

    if (data.downloadHistory) {
      this.downloadHistory = data.downloadHistory;
      await this.saveDownloadHistory();
    }
  }

  getStats() {
    const totalDownloads = this.downloadHistory.length;
    const successfulDownloads = this.downloadHistory.filter(
      (d) => d.status === "completed"
    ).length;
    const failedDownloads = this.downloadHistory.filter(
      (d) => d.status === "failed"
    ).length;
    const totalSize = this.downloadHistory
      .filter((d) => d.fileSize)
      .reduce((sum, d) => sum + d.fileSize, 0);

    return {
      totalDownloads,
      successfulDownloads,
      failedDownloads,
      successRate:
        totalDownloads > 0
          ? ((successfulDownloads / totalDownloads) * 100).toFixed(1)
          : 0,
      totalSize,
      averageSize: totalDownloads > 0 ? totalSize / totalDownloads : 0,
    };
  }
}

module.exports = Config;
