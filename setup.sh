#!/bin/bash

# 100xDevs Video Downloader Setup Script
# This script installs all dependencies and sets up the environment

set -e

echo "🚀 Setting up 100xDevs Video Downloader..."

# Check if Python is installed
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is not installed. Please install Python 3.7+ first."
    exit 1
fi

# Check if pip is installed
if ! command -v pip3 &> /dev/null; then
    echo "❌ pip3 is not installed. Please install pip first."
    exit 1
fi

echo "✅ Python and pip found"

# Install Python dependencies
echo "📦 Installing Python dependencies..."
pip3 install -r requirements.txt

# Check if Chrome is installed (for Selenium)
if command -v google-chrome &> /dev/null; then
    echo "✅ Google Chrome found"
elif command -v chromium-browser &> /dev/null; then
    echo "✅ Chromium found"
else
    echo "⚠️  Chrome/Chromium not found. Please install Google Chrome or Chromium browser"
    echo "   On Ubuntu/Debian: sudo apt install google-chrome-stable"
    echo "   On macOS: brew install --cask google-chrome"
    echo "   On Windows: Download from https://www.google.com/chrome/"
fi

# Install ChromeDriver using webdriver-manager (will be handled automatically)
echo "🔧 ChromeDriver will be managed automatically by webdriver-manager"

# Check if ffmpeg is installed
if command -v ffmpeg &> /dev/null; then
    echo "✅ FFmpeg found"
else
    echo "⚠️  FFmpeg not found. Installing..."
    # Try to install ffmpeg
    if command -v apt-get &> /dev/null; then
        sudo apt-get update && sudo apt-get install -y ffmpeg
    elif command -v brew &> /dev/null; then
        brew install ffmpeg
    elif command -v pacman &> /dev/null; then
        sudo pacman -S ffmpeg
    else
        echo "❌ Please install FFmpeg manually:"
        echo "   Ubuntu/Debian: sudo apt install ffmpeg"
        echo "   macOS: brew install ffmpeg"
        echo "   Windows: Download from https://ffmpeg.org/download.html"
    fi
fi

# Create downloads directory
mkdir -p downloads
echo "📁 Created downloads directory"

# Make the script executable
chmod +x video_downloader.py

echo ""
echo "🎉 Setup completed successfully!"
echo ""
echo "Usage examples:"
echo "  python3 video_downloader.py --list                    # List all courses"
echo "  python3 video_downloader.py --course 3               # Download course ID 3"
echo "  python3 video_downloader.py --help                   # Show help"
echo ""
echo "📊 The tool will use credentials from data.txt by default"
echo "🔐 You can also specify custom credentials with --email and --password"
echo ""
