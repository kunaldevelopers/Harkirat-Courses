# 100xDevs Video Downloader

An advanced CLI tool for downloading videos from the 100xDevs platform with support for multiple video formats including HLS, MP4, and more.

## Features

- 🚀 **Multi-format Support**: Download HLS (.m3u8), MP4, DASH, and other video formats
- 🔄 **Resume Downloads**: Automatically resume interrupted downloads
- 📊 **Progress Tracking**: Real-time download progress with speed and ETA
- 🎯 **Smart Detection**: Automatically detects video URLs and formats
- 📁 **Organized Storage**: Creates organized folder structures for courses
- 🔐 **Session Management**: Saves login sessions to avoid repeated authentication
- ⚡ **Concurrent Downloads**: Download multiple videos simultaneously
- 📈 **Download History**: Tracks all downloads with statistics
- 🛠️ **Configuration**: Customizable settings for optimal performance

## Installation

1. **Prerequisites**:

   - Node.js (version 14 or higher)
   - FFmpeg (for video processing)

2. **Clone or download the project**:

   ```bash
   cd /path/to/100xdevs-downloader
   ```

3. **Install dependencies**:

   ```bash
   npm install
   ```

4. **Run setup** (optional):
   ```bash
   npm run setup
   ```

## Quick Start

### Method 1: Using credentials file

Create a `data.txt` file with your credentials:

```
your-email@example.com
your-password
```

Then run:

```bash
node enhanced-downloader.js download
```

### Method 2: Command line arguments

```bash
node enhanced-downloader.js download -e your-email@example.com -p your-password
```

### Method 3: Interactive mode

```bash
node enhanced-downloader.js download
```

The tool will prompt you for credentials if not provided.

## Commands

### Download Videos

```bash
# Download all courses
node enhanced-downloader.js download

# Download specific course
node enhanced-downloader.js download -c https://app.100xdevs.com/course/course-id

# Specify output directory
node enhanced-downloader.js download -o /path/to/downloads

# Run in headless mode
node enhanced-downloader.js download --headless
```

### Configuration Management

```bash
# View current configuration
node enhanced-downloader.js config --list

# Set configuration value
node enhanced-downloader.js config --set maxConcurrentDownloads=5

# Get specific configuration
node enhanced-downloader.js config --get downloadPath

# Reset to defaults
node enhanced-downloader.js config --reset
```

### Download History

```bash
# View recent downloads
node enhanced-downloader.js history

# View last 50 downloads
node enhanced-downloader.js history -l 50

# Show download statistics
node enhanced-downloader.js history --stats

# Clear download history
node enhanced-downloader.js history --clear
```

## Configuration Options

| Option                    | Default                | Description                                   |
| ------------------------- | ---------------------- | --------------------------------------------- |
| `downloadPath`            | `~/Downloads/100xDevs` | Base directory for downloads                  |
| `maxConcurrentDownloads`  | `3`                    | Maximum simultaneous downloads                |
| `retryAttempts`           | `3`                    | Number of retry attempts for failed downloads |
| `timeout`                 | `30000`                | Request timeout in milliseconds               |
| `skipExisting`            | `true`                 | Skip files that already exist                 |
| `videoQuality`            | `best`                 | Preferred video quality                       |
| `createCourseDirectories` | `true`                 | Create separate folders for each course       |

## File Structure

```
100xdevs-downloader/
├── enhanced-downloader.js     # Main application
├── cli.js                     # CLI wrapper
├── utils/
│   ├── videoUtils.js         # Video processing utilities
│   ├── progressTracker.js    # Progress tracking and logging
│   └── config.js             # Configuration management
├── package.json              # Project dependencies
├── setup.js                  # Setup and dependency checker
└── README.md                 # This file
```

## Supported Video Formats

- **HLS (HTTP Live Streaming)**: `.m3u8` playlists with segment downloads
- **MP4**: Direct video file downloads
- **DASH**: Dynamic Adaptive Streaming over HTTP
- **WebM**: WebM video format
- **FLV**: Flash Video format

## Advanced Features

### Session Management

The tool automatically saves your login session, so you don't need to enter credentials every time:

```bash
# First login (saves session)
node enhanced-downloader.js download -e email -p password

# Subsequent runs (uses saved session)
node enhanced-downloader.js download
```

### Progress Tracking

Real-time progress display with:

- Download percentage
- Current speed (MB/s, KB/s)
- Estimated time remaining (ETA)
- Total downloaded vs. total size

### Error Handling

- Automatic retry on network failures
- Resume interrupted downloads
- Skip corrupted or incomplete files
- Detailed error reporting

### Download Validation

- File size verification
- Content integrity checks
- Automatic cleanup of failed downloads

## Troubleshooting

### Common Issues

1. **FFmpeg not found**:

   ```bash
   # Windows (using chocolatey)
   choco install ffmpeg

   # macOS (using homebrew)
   brew install ffmpeg

   # Ubuntu/Debian
   sudo apt install ffmpeg
   ```

2. **Permission errors**:

   - Ensure you have write permissions to the download directory
   - Run with appropriate permissions if needed

3. **Browser launch failed**:

   - Install required browser dependencies
   - Try running with `--headless` flag

4. **Login issues**:
   - Verify your credentials are correct
   - Clear saved session: `node enhanced-downloader.js config --set session={}`

### Debug Mode

Enable debug logging:

```bash
DEBUG=true node enhanced-downloader.js download
```

## Contributing

Feel free to contribute to this project by:

- Reporting bugs
- Suggesting new features
- Submitting pull requests
- Improving documentation

## License

MIT License - feel free to use and modify as needed.

## Disclaimer

This tool is for educational purposes only. Make sure you have the right to download the content and comply with the platform's terms of service.
