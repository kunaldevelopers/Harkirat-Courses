# 100xDevs Manual Video Collector

## Overview

A manual navigation system that lets you browse the 100xDevs course manually while automatically collecting all video links. Download starts when you press Ctrl twice.

## Features

- ✅ **37 weeks detected and saved** as individual .txt files
- 🖱️ **Manual browser navigation** - you control what to click
- 🔍 **Automatic link detection** - all URLs are collected automatically
- 🎥 **Video link extraction** - finds all video URLs you navigate to
- ⌨️ **Ctrl+C download trigger** - press Ctrl+C to start downloading
- 📁 **Organized file structure** - saves everything in proper folders
- 🎯 **Multiple video formats** - supports HLS (.m3u8), MP4, and more

## Quick Start

### 1. Install dependencies (if needed)

```bash
npm install
```

### 2. Start the manual collector

```bash
node start-manual-collector.js
```

### 3. Manual Navigation Process

1. **Browser opens** in visible mode (not headless)
2. **Login manually** with your 100xDevs credentials
3. **Navigate to course** https://app.100xdevs.com/courses/3
4. **Click through weeks** and videos you want to download
5. **All links are collected** automatically as you browse
6. **Press Ctrl+C** to start downloading

## File Structure

```
📁 week-files/          # Individual week files (week-0.txt to week-35.txt)
📁 collected-data/      # Navigation history and collected links
📁 100xDevs-Downloads/  # Downloaded videos
📄 weeks-list.txt       # Complete list of all 37 weeks
```

## How It Works

### Automatic Collection

- **Request Interception**: Captures all URLs as you navigate
- **Video Detection**: Automatically identifies video links (.mp4, .m3u8, etc.)
- **Navigation Tracking**: Records your browsing path through the course

### Download Trigger

- **Keyboard Listener**: Monitors for Ctrl+C key combination
- **Instant Start**: Downloads begin immediately after trigger
- **Background Processing**: Downloads continue while you can keep browsing

### Video Support

- **Direct Downloads**: MP4, WebM, AVI files
- **HLS Streams**: .m3u8 playlists with segment downloading
- **Authenticated Access**: Maintains session cookies for protected content

## Usage Examples

### Basic Usage

```bash
# Start the collector
node start-manual-collector.js

# Browser opens, navigate manually, press Ctrl+C when ready
```

### Advanced Usage

```bash
# Just run the collector component
node manual-collector.js
```

## Collected Data

### Navigation History

All pages you visit are saved with timestamps:

```json
{
  "navigationHistory": [
    {
      "url": "https://app.100xdevs.com/courses/3/week-1",
      "timestamp": "2025-01-01T12:00:00.000Z"
    }
  ]
}
```

### Link Collection

All discovered links are categorized:

```json
{
  "allLinks": ["https://..."],
  "videoLinks": ["https://video-url.m3u8"],
  "totalLinks": 150,
  "totalVideos": 25
}
```

## Week Files

Each week has its own .txt file in `week-files/`:

- `week-0.txt` → Week 0 - Warming up
- `week-1.txt` → Week 1
- `week-2.txt` → Week 2
- ... up to `week-35.txt`

## Tips for Best Results

### Navigation Strategy

1. **Start with Week 0** and go sequentially
2. **Click on video thumbnails** to load video players
3. **Wait for pages to load** completely before moving on
4. **Visit lecture and assignment sections** in each week

### Download Optimization

1. **Stable internet connection** recommended
2. **Don't close browser** during downloads
3. **Monitor console output** for progress updates
4. **Check download folder** for completed files

## Troubleshooting

### Common Issues

- **No videos found**: Make sure to click on video players, not just thumbnails
- **Download not starting**: Make sure to press Ctrl+C clearly (not too fast)
- **Browser crashes**: Restart with `node start-manual-collector.js`

### Debug Information

Check these files for troubleshooting:

- `collected-data/navigation-*.json` - Your browsing history
- `collected-data/links-*.json` - All collected links
- `100xDevs-Downloads/download-history.json` - Download results

## System Requirements

- Node.js 16+
- Chrome/Chromium browser
- Windows/Mac/Linux support
- Stable internet connection

---

**Ready to collect videos manually? Run `node start-manual-collector.js` and start browsing!** 🚀
