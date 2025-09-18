# Sober Panel

![Sober Panel Screenshot](Screenshot.png)

A cross-platform desktop application built with Electron and Python to manage, launch, and organize Sober App profiles with ease.

This panel provides a user-friendly graphical interface to handle all your profiles, eliminating the need for complex command-line operations.

## What is Sober?

[Sober](https://sober.vinegarhq.org/) is an unofficial, high-performance native port of **Roblox for Linux**. It allows users to play Roblox without emulators like Wine, often resulting in better performance than the official Windows client.

Sober achieves this by creating isolated profiles for each instance. While this is powerful for managing multiple accounts, it can become cumbersome to handle many profiles manually via the terminal.

**Sober Panel was created to solve exactly this problem.** It provides a simple and efficient graphical interface for all your Roblox profile management needs, making it the perfect companion for any serious Sober user.

## Features

-   **Profile Management**: Automatically scans and lists all your Sober profiles, including the Main Profile.
-   **Create & Clone**: Easily create new, empty profiles or clone them from existing ones.
-   **Group Management**: Organize profiles into logical groups (e.g., "Work," "Project X") and launch an entire group with one click.
-   **Staggered Launch**: Configure a delay between launches to avoid rate-limiting or system overload.
-   **Metadata**: Add custom icons (emojis) and tags to profiles for better organization and filtering.
-   **Real-time Status**: See which profiles are running, crashed, or idle with a live-updating UI.
-   **Dark & Light Themes**: Switch between themes for your viewing comfort.

## Installation (Ubuntu/Debian-based Linux)

Getting started is incredibly simple thanks to the setup script.

### Prerequisites

All you need is a fresh Ubuntu-based system with:
-   `git` and `curl` installed.
-   `sudo` (administrator) privileges.

### 1. Clone the Repository

First, clone this repository to your local machine and navigate into the directory.

```bash
git clone https://github.com/Nopals-sub/SoberPanel.git
cd SoberPanel
```

### 2. Run the Setup Script

Next, make the setup script executable and run it. This script will automatically install Sober Browser, Node.js, Python tools, and all project dependencies.

```bash
# Make the script executable
chmod +x setup.sh

# Run the script
./setup.sh
```

The script will guide you through the installation process.

### 3. Launch the Application

Once the setup script is complete, it will print the final instructions. To run the app, simply:

```bash
# 1. Activate the Python virtual environment
source venv/bin/activate

# 2. Start the desktop application
npm start
```

That's it! The Sober Panel window will now open.