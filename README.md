# Sober Panel Desktop

![Sober Panel Screenshot](Screenshot.png)

A cross-platform desktop application built with Electron and Python to manage, launch, and organize Sober browser profiles with ease.

## Features

-   **Profile Management**: Automatically scans and lists all your Sober profiles, including the Main Profile.
-   **Create & Clone**: Easily create new, empty profiles or clone them from existing ones.
-   **Launch Profiles**: Launch single or multiple profiles simultaneously.
-   **Staggered Launch**: Configure a delay between launches to avoid rate-limiting or system overload.
-   **Group Management**: Organize profiles into logical groups (e.g., "Work," "Project X") and launch an entire group with one click.
-   **Metadata**: Add custom icons (emojis) and tags to profiles for better organization and filtering.
-   **Real-time Status**: See which profiles are running, crashed, or idle with a live-updating UI.
-   **Dark & Light Themes**: Switch between themes for your viewing comfort.

## Tech Stack

-   **Frontend**: HTML, CSS, Vanilla JavaScript
-   **Backend**: Python, Flask, Flask-SocketIO
-   **Desktop Shell**: Electron
-   **Browser Automation**: Relies on Sober's command-line capabilities.

## Prerequisites

Before you begin, ensure you have the following installed on your system (Linux/Ubuntu guide):

-   [Sober Browser](https://flathub.org/apps/org.vinegarhq.Sober) (installed via Flatpak)
-   [Python 3.8+](https://www.python.org/)
-   [Node.js v18+](https://nodejs.org/) (with npm)
-   [Flatpak](https://flatpak.org/)

## Installation & Setup

1.  **Clone the repository:**
    ```bash
    git clone https://github.com/Nopals-sub/SoberPanel.git
    cd SoberPanel
    ```

2.  **Set up the Python environment:**
    It is highly recommended to use a virtual environment.
    ```bash
    # Create a virtual environment
    python3 -m venv venv

    # Activate it
    source venv/bin/activate

    # Install Python dependencies
    pip install -r requirements.txt
    ```

3.  **Install Node.js dependencies:**
    This will install Electron and other necessary packages.
    ```bash
    npm install
    ```

4.  **Run the application:**
    With the Python virtual environment still active, start the application.
    ```bash
    npm start
    ```
    The application window should appear, and it will automatically start the Python backend server.

## Usage

-   Use the sidebar to create new profiles or groups.
-   Click on profile cards to select them for a group launch.
-   Right-click on a profile card to access options like Launch, Edit, Clone, Rename, or Delete.
-   Use the toolbar to search, or filter by status and tags.
-   Manage your groups from the "Groups" view or the "Manage Groups" button.
-   Configure launch delay and theme in the Settings modal.

## License

This project is licensed under the MIT License. See the `LICENSE` file for details.