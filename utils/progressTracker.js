/**
 * Progress tracking and display utilities
 */

const chalk = require("chalk");
const { performance } = require("perf_hooks");

class ProgressTracker {
  constructor(title, total = 100) {
    this.title = title;
    this.total = total;
    this.current = 0;
    this.startTime = performance.now();
    this.lastUpdate = this.startTime;
    this.speed = 0;
    this.eta = 0;
  }

  update(current, downloaded = 0, total = 0) {
    this.current = current;
    const now = performance.now();
    const elapsed = (now - this.lastUpdate) / 1000;

    if (elapsed > 0.1) {
      // Update speed every 100ms
      this.speed = downloaded / ((now - this.startTime) / 1000);
      this.eta = total > downloaded ? (total - downloaded) / this.speed : 0;
      this.lastUpdate = now;
    }

    this.display();
  }

  display() {
    const percentage = Math.min(100, Math.max(0, this.current));
    const progressBar = this.createProgressBar(percentage);
    const speedText = this.formatSpeed(this.speed);
    const etaText = this.formatTime(this.eta);

    process.stdout.write(
      `\r${chalk.blue(this.title)}: ${progressBar} ${percentage.toFixed(
        1
      )}% | ${speedText} | ETA: ${etaText}    `
    );
  }

  createProgressBar(percentage, width = 30) {
    const filled = Math.round((percentage / 100) * width);
    const empty = width - filled;

    const filledBar = chalk.green("█".repeat(filled));
    const emptyBar = chalk.gray("░".repeat(empty));

    return `[${filledBar}${emptyBar}]`;
  }

  formatSpeed(bytesPerSecond) {
    if (bytesPerSecond === 0) return "0 B/s";

    const units = ["B/s", "KB/s", "MB/s", "GB/s"];
    let size = bytesPerSecond;
    let unitIndex = 0;

    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }

    return `${size.toFixed(1)} ${units[unitIndex]}`;
  }

  formatTime(seconds) {
    if (!seconds || seconds === Infinity) return "--:--";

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

  complete() {
    const totalTime = (performance.now() - this.startTime) / 1000;
    console.log(
      `\n${chalk.green("✓")} ${this.title} completed in ${this.formatTime(
        totalTime
      )}`
    );
  }

  error(message) {
    console.log(`\n${chalk.red("✗")} ${this.title} failed: ${message}`);
  }
}

class MultiProgressTracker {
  constructor() {
    this.trackers = new Map();
    this.activeCount = 0;
  }

  addTracker(id, title, total = 100) {
    const tracker = new ProgressTracker(title, total);
    this.trackers.set(id, tracker);
    this.activeCount++;
    return tracker;
  }

  updateTracker(id, current, downloaded = 0, total = 0) {
    const tracker = this.trackers.get(id);
    if (tracker) {
      tracker.update(current, downloaded, total);
    }
  }

  completeTracker(id) {
    const tracker = this.trackers.get(id);
    if (tracker) {
      tracker.complete();
      this.trackers.delete(id);
      this.activeCount--;
    }
  }

  errorTracker(id, message) {
    const tracker = this.trackers.get(id);
    if (tracker) {
      tracker.error(message);
      this.trackers.delete(id);
      this.activeCount--;
    }
  }

  hasActiveTrackers() {
    return this.activeCount > 0;
  }

  getActiveCount() {
    return this.activeCount;
  }
}

class Logger {
  static info(message, ...args) {
    console.log(chalk.blue("ℹ"), message, ...args);
  }

  static success(message, ...args) {
    console.log(chalk.green("✓"), message, ...args);
  }

  static warning(message, ...args) {
    console.log(chalk.yellow("⚠"), message, ...args);
  }

  static error(message, ...args) {
    console.log(chalk.red("✗"), message, ...args);
  }

  static debug(message, ...args) {
    if (process.env.DEBUG) {
      console.log(chalk.gray("🐛"), message, ...args);
    }
  }

  static section(title) {
    console.log("\n" + chalk.cyan("═".repeat(50)));
    console.log(chalk.cyan.bold(`  ${title}`));
    console.log(chalk.cyan("═".repeat(50)));
  }

  static subsection(title) {
    console.log("\n" + chalk.blue("─".repeat(30)));
    console.log(chalk.blue.bold(`  ${title}`));
    console.log(chalk.blue("─".repeat(30)));
  }
}

module.exports = {
  ProgressTracker,
  MultiProgressTracker,
  Logger,
};
