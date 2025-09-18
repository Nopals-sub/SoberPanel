# -*- coding: utf-8 -*-
"""
Backend server for the Sober Panel application.

This script uses Flask and Flask-SocketIO to provide a web interface for
managing and launching Sober browser profiles. It handles profile scanning,
creation, deletion, launching, and state management, communicating with the
frontend via WebSockets.
"""

import getpass
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
# import webbrowser <-- Tidak diperlukan lagi untuk Electron
from datetime import datetime

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from flask_socketio import SocketIO, emit

# --- Core Application Logic ---

class LauncherCore:
    """
    Handles all non-UI backend logic for the Sober Panel.

    This class manages application state, including profiles, running processes,
    and user settings like groups and metadata. It interacts with the file
    system to manage profile data and with the operating system to launch and
    monitor Sober processes.
    """
    SETTINGS_JSON = "SL_Settings.json"
    MAIN_PROFILE_NAME = "Main Profile"

    def __init__(self, socketio_instance):
        """
        Initializes the LauncherCore.

        Args:
            socketio_instance (SocketIO): The Flask-SocketIO instance for
                                          real-time communication.
        """
        self.socketio = socketio_instance
        
        script_dir = os.path.dirname(os.path.abspath(__file__))
        self.base_dir = os.path.join(script_dir, "Sober_Profiles")
        
        if not os.path.exists(self.base_dir):
            print(f"Profile directory not found. Creating at: {self.base_dir}")
            os.makedirs(self.base_dir)
        else:
            print(f"Using existing profile directory: {self.base_dir}")

        self.processes = {}  # {profile_name: subprocess.Popen}
        self.crashed_profiles = set()
        self.profile_metadata = {}
        self.groups = {}
        
        self.load_settings()

        # Start a background thread to monitor running Sober processes.
        self.process_checker_thread = threading.Thread(
            target=self._check_processes_loop, daemon=True
        )
        self.process_checker_thread.start()

    def _broadcast_state(self):
        """Emits the current application state to all connected clients."""
        state = self.get_full_state()
        self.socketio.emit('state_update', state)

    def _broadcast_notification(self, message, msg_type='info'):
        """
        Emits a notification to all connected clients.

        Args:
            message (str): The notification message.
            msg_type (str): The type of message ('info', 'success', 'error').
        """
        self.socketio.emit(
            'notification', {'message': message, 'type': msg_type}
        )

    def load_settings(self):
        """Loads profile metadata and groups from the settings JSON file."""
        data = {}
        if os.path.exists(self.SETTINGS_JSON):
            try:
                with open(self.SETTINGS_JSON, "r", encoding="utf-8") as f:
                    data = json.load(f)
            except json.JSONDecodeError:
                print("Warning: Could not decode settings JSON. Starting fresh.")
                data = {}
        
        self.profile_metadata = data.get("profile_metadata", {})
        self.groups = data.get("groups", {})
        print("Settings loaded successfully.")

    def save_settings(self):
        """Saves the current metadata and groups to the settings JSON file."""
        data = {
            "profile_metadata": self.profile_metadata,
            "groups": self.groups,
        }
        with open(self.SETTINGS_JSON, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        print("Settings saved successfully.")
        self._broadcast_state()

    def get_login_status(self, profile_path):
        """
        Analyzes a profile's session file to determine its login status.

        Args:
            profile_path (str): The absolute path to the profile directory.

        Returns:
            dict: A dictionary containing status, message, and login details.
        """
        session_indicator = os.path.join(
            profile_path, ".var/app/org.vinegarhq.Sober/data/sober/cookies"
        )
        if not os.path.exists(session_indicator):
            return {'status': 'not_logged_in', 'message': 'Not Logged In'}

        file_stat = os.stat(session_indicator)
        session_age_seconds = time.time() - file_stat.st_mtime
        session_age_hours = session_age_seconds / 3600

        if os.path.getsize(session_indicator) == 0:
            status, message = 'empty', 'Login data empty'
        elif session_age_hours < 24:
            status, message = 'fresh', 'Login (fresh session)'
        elif session_age_hours < 168:
            status, message = 'old', 'Login (old session)'
        else:
            status, message = 'expired', 'Session expired'
        
        return {
            'status': status, 'message': message,
            'last_login': datetime.fromtimestamp(
                file_stat.st_mtime
            ).strftime("%Y-%m-%d %H:%M"),
            'session_age_hours': round(session_age_hours, 1)
        }

    def scan_for_profiles(self):
        """
        Scans the filesystem for all available Sober profiles.

        Returns:
            list: A list of dictionaries, each representing a profile.
        """
        profiles = []
        
        main_profile_path = os.path.expanduser("~")
        profiles.append({
            'name': self.MAIN_PROFILE_NAME,
            'path': main_profile_path,
            'status': self.get_login_status(main_profile_path),
            'metadata': self.profile_metadata.get(self.MAIN_PROFILE_NAME, {})
        })

        if not os.path.exists(self.base_dir):
            return profiles

        disk_profiles = []
        try:
            with os.scandir(self.base_dir) as entries:
                for entry in entries:
                    if entry.is_dir() and os.path.exists(
                        os.path.join(entry.path, ".local")
                    ):
                        disk_profiles.append(entry.name)
        except OSError as e:
            print(f"Error scanning for profiles: {e}")

        disk_profiles.sort(
            key=lambda s: [int(c) if c.isdigit() else c.lower() 
                           for c in re.split('([0-9]+)', s)]
        )

        for name in disk_profiles:
            path = os.path.join(self.base_dir, name)
            profiles.append({
                'name': name,
                'path': path,
                'status': self.get_login_status(path),
                'metadata': self.profile_metadata.get(name, {})
            })
        
        return profiles

    def get_full_state(self):
        """
        Compiles the complete current state of the application.

        Returns:
            dict: A dictionary containing all state information for the UI.
        """
        return {
            "base_dir": self.base_dir,
            "profiles": self.scan_for_profiles(),
            "groups": self.groups,
            "running_processes": list(self.processes.keys()),
            "crashed_profiles": list(self.crashed_profiles)
        }
        
    def create_profile(self, profile_name, copy_from):
        """
        Creates a new profile directory, optionally copying from an existing one.

        Args:
            profile_name (str): The name for the new profile.
            copy_from (str): The name of the profile to copy data from, or None.

        Returns:
            dict: A result dictionary with 'success' and 'message'/'error'.
        """
        if not profile_name:
            return {"success": False, "error": "Profile name cannot be empty."}

        profile_path = os.path.join(self.base_dir, profile_name)
        if os.path.exists(profile_path):
            return {"success": False, "error": f"Profile '{profile_name}' already exists."}

        try:
            os.makedirs(os.path.join(profile_path, ".local"), exist_ok=True)
            if copy_from:
                user = getpass.getuser()
                if copy_from == self.MAIN_PROFILE_NAME:
                    src = f"/home/{user}/.var/app/org.vinegarhq.Sober/"
                else:
                    src = os.path.join(
                        self.base_dir, copy_from, ".var/app/org.vinegarhq.Sober/"
                    )

                if not os.path.exists(src):
                     return {"success": False, "error": f"Source profile '{copy_from}' not found."}

                dst_parent = os.path.join(profile_path, ".var/app/")
                os.makedirs(dst_parent, exist_ok=True)
                shutil.copytree(
                    src, os.path.join(dst_parent, "org.vinegarhq.Sober"), 
                    dirs_exist_ok=True
                )
                
                appdata_path = os.path.join(
                    dst_parent, "org.vinegarhq.Sober/data/sober/appData"
                )
                if os.path.exists(appdata_path):
                    shutil.rmtree(appdata_path, ignore_errors=True)
            
            self._broadcast_state()
            copy_msg = f" by copying from '{copy_from}'." if copy_from else "."
            msg = f"Profile '{profile_name}' created successfully" + copy_msg
            return {"success": True, "message": msg}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def launch_profiles(self, profile_names, delay=0):
        """
        Launches one or more Sober profiles.

        Args:
            profile_names (list): A list of profile names to launch.
            delay (int): The delay in seconds between each launch.

        Returns:
            dict: A result dictionary with launched profiles and any errors.
        """
        launched = []
        errors = []

        def do_launch(profile):
            """Inner function to handle the launch of a single profile."""
            if profile in self.processes and self.processes[profile].poll() is None:
                print(f"Skipping '{profile}' as it is already running.")
                return

            if profile in self.crashed_profiles:
                self.crashed_profiles.remove(profile)

            if profile == self.MAIN_PROFILE_NAME:
                command = "flatpak run org.vinegarhq.Sober"
            else:
                profile_path = os.path.join(self.base_dir, profile)
                command = f'env HOME="{profile_path}" flatpak run org.vinegarhq.Sober'
            
            try:
                proc = subprocess.Popen(command, shell=True)
                self.processes[profile] = proc
                launched.append(profile)
                print(f"Launched: {profile}")
            except Exception as e:
                errors.append({"profile": profile, "error": str(e)})
                print(f"Failed to launch {profile}: {e}")
            
            self._broadcast_state()

        if delay > 0:
            for i, profile_name in enumerate(profile_names):
                t = threading.Timer(i * delay, do_launch, args=[profile_name])
                t.start()
        else:
            for profile_name in profile_names:
                do_launch(profile_name)

        return {"success": True, "launched": launched, "errors": errors}

    def kill_all_sessions(self):
        """
        Terminates all running Sober Flatpak processes.

        Returns:
            dict: A result dictionary.
        """
        try:
            subprocess.run(
                "flatpak kill org.vinegarhq.Sober", shell=True, check=True
            )
            self.processes.clear()
            self._broadcast_state()
            return {"success": True, "message": "All sessions stopped successfully."}
        except Exception as e:
            return {"success": False, "error": str(e)}
    
    def delete_profiles(self, profile_names):
        """
        Permanently deletes one or more profile directories.

        Args:
            profile_names (list): A list of profile names to delete.

        Returns:
            dict: A result dictionary with counts and any errors.
        """
        deleted_count = 0
        errors = []
        for name in profile_names:
            if name == self.MAIN_PROFILE_NAME:
                errors.append(f"Cannot delete {self.MAIN_PROFILE_NAME}.")
                continue
            
            profile_path = os.path.join(self.base_dir, name)
            if os.path.exists(profile_path):
                try:
                    shutil.rmtree(profile_path)
                    if name in self.profile_metadata:
                        del self.profile_metadata[name]
                    for group_name, profiles in list(self.groups.items()):
                        if name in profiles:
                            self.groups[group_name].remove(name)
                    deleted_count += 1
                except Exception as e:
                    errors.append(f"Failed to delete '{name}': {e}")
            else:
                errors.append(f"Profile '{name}' not found on disk.")

        if deleted_count > 0:
            self.save_settings()
        
        return {"success": not errors, "deleted": deleted_count, "errors": errors}

    def update_profile_metadata(self, profile_name, metadata):
        """
        Updates the metadata (icon, tags) for a specific profile.

        Args:
            profile_name (str): The name of the profile to update.
            metadata (dict): A dictionary containing 'icon' and/or 'tags'.

        Returns:
            dict: A result dictionary.
        """
        if profile_name not in self.profile_metadata:
            self.profile_metadata[profile_name] = {}
        
        if 'icon' in metadata:
            self.profile_metadata[profile_name]['icon'] = metadata['icon']
        if 'tags' in metadata:
            tags = [tag.strip() for tag in metadata['tags'] if tag.strip()]
            self.profile_metadata[profile_name]['tags'] = sorted(list(set(tags)))

        self.save_settings()
        return {"success": True, "message": f"Metadata for '{profile_name}' has been updated."}

    def rename_profile(self, old_name, new_name):
        """
        Renames a profile directory and updates all associated settings.

        Args:
            old_name (str): The current name of the profile.
            new_name (str): The desired new name for the profile.

        Returns:
            dict: A result dictionary.
        """
        if not new_name or not new_name.strip():
            return {"success": False, "error": "New name cannot be empty."}
        if old_name == self.MAIN_PROFILE_NAME or new_name == self.MAIN_PROFILE_NAME:
            return {"success": False, "error": "Main Profile cannot be renamed."}
        if old_name in self.processes:
            return {"success": False, "error": "Cannot rename a running profile."}

        old_path = os.path.join(self.base_dir, old_name)
        new_path = os.path.join(self.base_dir, new_name)

        if not os.path.exists(old_path):
            return {"success": False, "error": f"Profile '{old_name}' not found."}
        if os.path.exists(new_path):
            return {"success": False, "error": f"A profile named '{new_name}' already exists."}

        try:
            os.rename(old_path, new_path)
            if old_name in self.profile_metadata:
                self.profile_metadata[new_name] = self.profile_metadata.pop(old_name)
            for group, profiles in self.groups.items():
                if old_name in profiles:
                    profiles.remove(old_name)
                    profiles.append(new_name)
            self.save_settings()
            return {"success": True, "message": f"Profile '{old_name}' was renamed to '{new_name}'."}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def save_group(self, group_name, profile_names):
        """
        Creates or updates a group with a list of profile names.

        Args:
            group_name (str): The name of the group.
            profile_names (list): The list of profiles in this group.

        Returns:
            dict: A result dictionary.
        """
        self.groups[group_name] = profile_names
        self.save_settings()
        return {"success": True, "message": f"Group '{group_name}' saved."}

    def delete_group(self, group_name):
        """
        Deletes a group.

        Args:
            group_name (str): The name of the group to delete.

        Returns:
            dict: A result dictionary.
        """
        if group_name in self.groups:
            del self.groups[group_name]
            self.save_settings()
            return {"success": True, "message": f"Group '{group_name}' deleted."}
        return {"success": False, "error": "Group not found."}

    def _check_processes_loop(self):
        """
        A background loop that runs continuously to monitor running processes.
        It detects when a process has closed or crashed and updates the state.
        """
        while True:
            time.sleep(2)
            closed_profiles = []
            if not self.processes:
                continue

            for p, proc in list(self.processes.items()):
                if proc.poll() is not None:
                    closed_profiles.append(p)
                    if proc.returncode != 0 and proc.returncode is not None:
                        print(f"Process '{p}' crashed! Exit code: {proc.returncode}")
                        self.crashed_profiles.add(p)
                        self._broadcast_notification(
                            f"Profile '{p}' closed unexpectedly.", 'error'
                        )

            if closed_profiles:
                for p in closed_profiles:
                    if p in self.processes:
                        del self.processes[p]
                print(f"Detected closed processes: {', '.join(closed_profiles)}")
                self._broadcast_state()

# --- Web Server (Flask & SocketIO) ---

app = Flask(__name__, static_folder='.', static_url_path='')
CORS(app)
socketio = SocketIO(app, cors_allowed_origins="*")
core = LauncherCore(socketio)

@app.route('/')
def index():
    return send_from_directory('.', 'index.html')

@app.route('/api/state', methods=['GET'])
def get_state():
    return jsonify(core.get_full_state())

@app.route('/api/create_profile', methods=['POST'])
def create_profile():
    data = request.json
    return jsonify(core.create_profile(data.get('name'), data.get('copy_from')))

@app.route('/api/launch', methods=['POST'])
def launch():
    data = request.json
    return jsonify(core.launch_profiles(
        data.get('profiles', []), data.get('delay', 0))
    )

@app.route('/api/kill_all', methods=['POST'])
def kill_all():
    return jsonify(core.kill_all_sessions())

@app.route('/api/delete_profiles', methods=['POST'])
def delete_profiles():
    return jsonify(core.delete_profiles(request.json.get('profiles', [])))

@app.route('/api/update_metadata', methods=['POST'])
def update_metadata():
    data = request.json
    return jsonify(core.update_profile_metadata(
        data.get('name'), data.get('metadata', {}))
    )

@app.route('/api/rename_profile', methods=['POST'])
def rename_profile():
    data = request.json
    return jsonify(core.rename_profile(
        data.get('old_name'), data.get('new_name'))
    )

@app.route('/api/clone_profile', methods=['POST'])
def clone_profile():
    data = request.json
    return jsonify(core.create_profile(
        data.get('new_name'), data.get('source_name'))
    )

@app.route('/api/save_group', methods=['POST'])
def save_group():
    data = request.json
    return jsonify(core.save_group(data.get('name'), data.get('profiles')))

@app.route('/api/delete_group', methods=['POST'])
def delete_group():
    data = request.json
    return jsonify(core.delete_group(data.get('name')))

@app.route('/api/launch_group', methods=['POST'])
def launch_group():
    data = request.json
    group_name = data.get('name')
    delay = data.get('delay', 0)
    if group_name in core.groups:
        return jsonify(core.launch_profiles(core.groups[group_name], delay))
    return jsonify({"success": False, "error": "Group not found."})

@socketio.on('connect')
def handle_connect():
    print('Client connected!')
    emit('state_update', core.get_full_state())

@socketio.on('disconnect')
def handle_disconnect():
    print('Client disconnected!')

@socketio.on('request_state')
def handle_request_state():
    emit('state_update', core.get_full_state())

if __name__ == '__main__':
    host = '127.0.0.1'
    port = 3333
    url = f"http://{host}:{port}"
    
    print(f"Sober Panel Backend running at {url}")
    # Pesan ini sekarang lebih relevan untuk mode non-Electron
    print("This server is now managed by Electron. Run 'npm start' to launch the app.")
    
    # Bagian ini tidak diperlukan lagi karena Electron yang membuka jendela
    # def open_browser():
    #     try:
    #         webbrowser.open(url)
    #     except Exception as e:
    #         print(f"Could not open browser automatically: {e}")
    #
    # threading.Timer(1.5, open_browser).start()
    
    try:
        # Menghapus 'debug=True' jika ada, agar tidak menyebabkan restart yang tidak perlu
        socketio.run(app, host=host, port=port)
    except KeyboardInterrupt:
        print("\nServer shut down manually.")
        sys.exit(0)