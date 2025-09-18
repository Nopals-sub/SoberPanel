#!/bin/bash

set -e

echo_step() {
  echo "======================================================"
  echo "➡️  $1"
  echo "======================================================"
}

echo_step "Updating and upgrading system packages..."
sudo apt update && sudo apt upgrade -y

echo_step "Installing Flatpak and Sober Browser..."
sudo apt install -y flatpak gnome-software-plugin-flatpak
flatpak remote-add --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo
flatpak install flathub org.vinegarhq.Sober -y

echo_step "Installing Python tools (pip, venv)..."
sudo apt install -y python3-pip python3-venv

echo_step "Installing Node.js (v20.x) and npm..."

if [ ! -f "/etc/apt/sources.list.d/nodesource.list" ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
fi
sudo apt-get install -y nodejs

echo_step "Setting up Python virtual environment..."
python3 -m venv venv

echo_step "Installing Python dependencies into venv..."

./venv/bin/pip install -r requirements.txt

echo_step "Installing Node.js dependencies..."
npm install

echo_step "Setup Complete!"
echo ""
echo "✅ All dependencies have been installed."
echo "To run the application, please use the following commands:"
echo ""
echo "1. Activate the Python environment:"
echo "   source venv/bin/activate"
echo ""
echo "2. Start the application:"
echo "   npm start"
echo ""