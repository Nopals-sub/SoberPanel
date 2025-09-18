/**
 * @file Main client-side script for the Sober Panel application.
 * @description Handles UI interactions, WebSocket communication with the backend,
 * and dynamic rendering of the application state.
 */

document.addEventListener('DOMContentLoaded', () => {
    // Establish WebSocket connection with the server
    const socket = io.connect('http://127.0.0.1:3333', { // <-- PERUBAHAN DI SINI
        reconnectionAttempts: 10,
        reconnectionDelay: 3000
    });

    // --- DOM Element References ---
    // Status & Global
    const connectionStatus = document.getElementById('connection-status');
    const baseDirDisplay = document.getElementById('base-dir-display');
    const toast = document.getElementById('toast');
    const contextMenu = document.getElementById('context-menu');
    const modalBackdrop = document.getElementById('modal-backdrop');
    const connectionErrorOverlay = document.getElementById('connection-error-overlay');

    // Main Views & Toolbar
    const toolbar = document.querySelector('.toolbar');
    const profileList = document.getElementById('profile-list');
    const groupsViewContent = document.getElementById('groups-view-content');
    const viewAllProfilesBtn = document.getElementById('view-all-profiles-btn');
    const viewGroupsBtn = document.getElementById('view-groups-btn');
    const manageGroupsBtn = document.getElementById('manage-groups-btn');

    // Toolbar Controls
    const searchBar = document.getElementById('search-bar');
    const statusFilter = document.getElementById('status-filter');
    const tagFilter = document.getElementById('tag-filter');

    // Sidebar Buttons
    const addProfileBtn = document.getElementById('add-profile-btn');
    const createGroupBtn = document.getElementById('create-group-btn');
    const launchSelectedBtn = document.getElementById('launch-selected-btn');
    const killAllBtn = document.getElementById('kill-all-btn');
    const settingsBtn = document.getElementById('settings-btn');

    // Modals
    const metadataModal = document.getElementById('metadata-modal');
    const createProfileModal = document.getElementById('create-profile-modal');
    const settingsModal = document.getElementById('settings-modal');
    const deleteConfirmModal = document.getElementById('delete-confirm-modal');
    const nameInputModal = document.getElementById('name-input-modal');
    const groupsModal = document.getElementById('groups-modal');

    // Modal-specific Elements
    const metadataModalTitle = document.getElementById('metadata-modal-title');
    const profileIconInput = document.getElementById('profile-icon-input');
    const profileTagsInput = document.getElementById('profile-tags-input');
    const metadataSaveBtn = document.getElementById('metadata-save-btn');
    const metadataCancelBtn = document.getElementById('metadata-cancel-btn');
    const newProfileNameInput = document.getElementById('new-profile-name');
    const copyFromSelect = document.getElementById('copy-from-select');
    const createProfileConfirmBtn = document.getElementById('create-profile-confirm-btn');
    const createProfileCancelBtn = document.getElementById('create-profile-cancel-btn');
    const settingsCloseBtn = document.getElementById('settings-close-btn');
    const staggeredCheckbox = document.getElementById('staggered-launch-checkbox');
    const delayInput = document.getElementById('staggered-delay-input');
    const themeToggle = document.getElementById('theme-toggle-checkbox');
    const deleteProfileList = document.getElementById('delete-profile-list');
    const deleteConfirmBtn = document.getElementById('delete-confirm-btn');
    const deleteCancelBtn = document.getElementById('delete-cancel-btn');
    const nameInputTitle = document.getElementById('name-input-title');
    const nameInputLabel = document.getElementById('name-input-label');
    const nameInputField = document.getElementById('name-input-field');
    const nameInputConfirmBtn = document.getElementById('name-input-confirm-btn');
    const nameInputCancelBtn = document.getElementById('name-input-cancel-btn');
    const groupsModalList = document.getElementById('groups-modal-list');
    const groupEditorContent = document.getElementById('group-editor-content');
    const groupsModalCloseBtn = document.getElementById('groups-modal-close-btn');

    // --- Application State ---
    let appState = { profiles: [], running_processes: [], crashed_profiles: [], groups: {} };
    let selectedProfiles = new Set();
    let currentProfileForContextMenu = null;
    let nameInputCallback = null;
    let profilesToDelete = [];
    let currentView = 'profiles'; // 'profiles' or 'groups'
    let editingGroup = null;

    // --- Constants ---
    const STATUS_ICON_MAP = {
        'not_logged_in': 'bx-circle',
        'empty': 'bxs-error-circle',
        'fresh': 'bxs-check-circle',
        'old': 'bxs-time-five',
        'expired': 'bxs-error-circle'
    };

    // --- WebSocket Event Handlers ---
    socket.on('connect', () => {
        connectionStatus.textContent = '🟢 Connected';
        connectionErrorOverlay.style.display = 'none';
    });

    socket.on('disconnect', () => {
        connectionStatus.textContent = '🔴 Disconnected';
        connectionErrorOverlay.style.display = 'flex';
        profileList.innerHTML = '';
        groupsViewContent.innerHTML = '';
    });

    socket.on('state_update', (state) => {
        appState = state;
        updateUI();
    });

    socket.on('notification', (data) => {
        showToast(data.message, data.type);
    });

    // --- Core UI Rendering ---

    /**
     * Main function to update the entire UI based on the current appState.
     */
    function updateUI() {
        baseDirDisplay.textContent = appState.base_dir || 'Not set';
        renderMainContent();
    }

    /**
     * Renders the primary content area based on the current view ('profiles' or 'groups').
     */
    function renderMainContent() {
        const isProfilesView = currentView === 'profiles';
        toolbar.style.display = isProfilesView ? 'flex' : 'none';
        launchSelectedBtn.style.display = isProfilesView ? 'flex' : 'none';
        manageGroupsBtn.style.display = !isProfilesView ? 'flex' : 'none';
        profileList.style.display = isProfilesView ? 'grid' : 'none';
        groupsViewContent.style.display = !isProfilesView ? 'grid' : 'none';

        if (isProfilesView) {
            renderProfileList();
        } else {
            renderGroupsView();
        }
    }

    /**
     * Renders the grid of profile cards based on current filters.
     */
    function renderProfileList() {
        profileList.innerHTML = '';
        const searchTerm = searchBar.value.toLowerCase();
        const status = statusFilter.value;
        const tag = tagFilter.value.toLowerCase();

        getFilteredProfiles(searchTerm, status, tag).forEach(profile => {
            const isSelected = selectedProfiles.has(profile.name);
            const isRunning = appState.running_processes.includes(profile.name);
            const isCrashed = appState.crashed_profiles.includes(profile.name);
            const { metadata = {}, status: profileStatus } = profile;
            const { tags = [], icon = '' } = metadata;
            const statusIconClass = STATUS_ICON_MAP[profileStatus.status] || 'bx-question-mark';

            const card = document.createElement('div');
            card.className = 'profile-card';
            card.classList.toggle('selected', isSelected);
            card.classList.toggle('running', isRunning);
            card.classList.toggle('crashed', isCrashed);
            card.dataset.profileName = profile.name;

            const tagsHTML = tags.map(t => `<span class="profile-tag">${t}</span>`).join('');
            card.innerHTML = `
                <div class="profile-header">
                    <i class='bx ${statusIconClass} profile-status-icon status-icon-${profileStatus.status}'></i>
                    ${isCrashed ? `<i class='bx bxs-error-alt profile-crash-icon' style="color:var(--danger);"></i>` : ''}
                    ${icon ? `<span class="profile-custom-icon">${icon}</span>` : ''}
                    <span class="profile-name">${profile.name}</span>
                </div>
                <div class="profile-details">
                    Status: ${isCrashed ? 'CRASHED' : profileStatus.message}<br>
                    Last Active: ${profileStatus.last_login || 'N/A'}
                </div>
                <div class="profile-tags">${tagsHTML}</div>
            `;
            card.addEventListener('click', () => toggleProfileSelection(profile.name));
            card.addEventListener('contextmenu', (e) => showContextMenu(e, profile.name));
            profileList.appendChild(card);
        });
    }

    /**
     * Renders the grid of group cards.
     */
    function renderGroupsView() {
        groupsViewContent.innerHTML = '';
        const profileMap = new Map(appState.profiles.map(p => [p.name, p]));

        Object.keys(appState.groups).forEach((groupName, index) => {
            const groupCard = document.createElement('div');
            groupCard.className = 'group-card';
            groupCard.style.animationDelay = `${index * 0.07}s`;

            const profilesInGroup = appState.groups[groupName];
            const profileItemsHTML = profilesInGroup.map(profileName => {
                const profile = profileMap.get(profileName);
                if (!profile) return '';

                const isRunning = appState.running_processes.includes(profileName);
                const isCrashed = appState.crashed_profiles.includes(profileName);
                const statusIconClass = STATUS_ICON_MAP[profile.status.status] || 'bx-question-mark';
                
                let itemClass = 'group-profile-item';
                if (isRunning) itemClass += ' running';
                if (isCrashed) itemClass += ' crashed';

                return `
                    <div class="${itemClass}">
                        <i class='bx ${isCrashed ? 'bxs-error-alt' : statusIconClass} profile-status-icon status-icon-${isCrashed ? 'expired' : profile.status.status}'></i>
                        <span>${profile.name}</span>
                    </div>`;
            }).join('');

            groupCard.innerHTML = `
                <div class="group-card-header">
                    <span class="group-card-title">${groupName}</span>
                    <button class="group-card-edit-btn" data-group-name="${groupName}"><i class='bx bxs-edit'></i> Edit</button>
                    <button class="group-card-launch-btn" data-group-name="${groupName}"><i class='bx bxs-rocket'></i> Launch</button>
                </div>
                <div class="group-profile-list">
                    ${profileItemsHTML || '<p>This group is empty.</p>'}
                </div>
            `;
            groupsViewContent.appendChild(groupCard);
        });
    }

    /**
     * Filters the global profile list based on search, status, and tag criteria.
     * @param {string} searchTerm - The text from the search bar.
     * @param {string} status - The selected status from the dropdown.
     * @param {string} tag - The text from the tag filter input.
     * @returns {Array} An array of filtered profile objects.
     */
    function getFilteredProfiles(searchTerm, status, tag) {
        return appState.profiles.filter(p => {
            const nameMatch = p.name.toLowerCase().includes(searchTerm);
            const statusMatch = status === 'all' || p.status.status === status;
            const tagMatch = !tag || (p.metadata.tags && p.metadata.tags.some(t => t.toLowerCase().includes(tag)));
            return nameMatch && statusMatch && tagMatch;
        });
    }

    // --- UI Interactions & Helpers ---

    /**
     * Toggles the selection state of a profile.
     * @param {string} profileName - The name of the profile to toggle.
     */
    function toggleProfileSelection(profileName) {
        if (selectedProfiles.has(profileName)) {
            selectedProfiles.delete(profileName);
        } else {
            selectedProfiles.add(profileName);
        }
        renderProfileList();
    }

    /**
     * Displays a temporary notification toast.
     * @param {string} message - The message to display.
     * @param {string} [type='success'] - The type of toast ('success', 'error', 'info').
     */
    function showToast(message, type = 'success') {
        toast.textContent = message;
        toast.className = `show ${type}`;
        setTimeout(() => {
            toast.className = toast.className.replace('show', '');
        }, 3000);
    }

    /**
     * Handles the response from an API call, showing a toast message.
     * @param {object} data - The JSON response from the server.
     */
    function handleApiResponse(data) {
        if (data.success) {
            showToast(data.message, 'success');
        } else {
            showToast(`Error: ${data.error}`, 'error');
        }
    }

    /**
     * Switches the main view between 'profiles' and 'groups'.
     * @param {string} viewName - The name of the view to switch to.
     */
    function setView(viewName) {
        currentView = viewName;
        viewAllProfilesBtn.classList.toggle('active', viewName === 'profiles');
        viewGroupsBtn.classList.toggle('active', viewName === 'groups');
        renderMainContent();
    }

    /**
     * A generic helper to show a modal and the backdrop.
     * @param {HTMLElement} modalElement - The modal element to display.
     */
    function showModal(modalElement) {
        modalBackdrop.style.display = 'block';
        modalElement.style.display = 'block';
    }

    /**
     * A generic helper to hide a modal and the backdrop.
     * @param {HTMLElement} modalElement - The modal element to hide.
     */
    function hideModal(modalElement) {
        modalBackdrop.style.display = 'none';
        modalElement.style.display = 'none';
    }

    // --- API Communication ---

    /**
     * A wrapper for the Fetch API to communicate with the backend.
     * @param {string} endpoint - The API endpoint to call (e.g., '/api/launch').
     * @param {string} method - The HTTP method (e.g., 'POST').
     * @param {object} body - The JSON payload for the request.
     * @returns {Promise<object>} A promise that resolves to the JSON response.
     */
    function callApi(endpoint, method, body) {
        return fetch(`http://127.0.0.1:3333${endpoint}`, { // <-- Menambahkan base URL di sini juga untuk konsistensi
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        }).then(res => res.json());
    }

    // --- Event Listeners Setup ---

    // View Switching
    viewAllProfilesBtn.addEventListener('click', () => setView('profiles'));
    viewGroupsBtn.addEventListener('click', () => setView('groups'));
    manageGroupsBtn.addEventListener('click', () => {
        editingGroup = null;
        renderGroupsModalList();
        renderGroupEditor();
        showModal(groupsModal);
    });

    // Group Card Actions (Launch/Edit)
    groupsViewContent.addEventListener('click', (e) => {
        const target = e.target.closest('button');
        if (!target) return;

        const groupName = target.dataset.groupName;
        if (target.classList.contains('group-card-launch-btn')) {
            const delay = staggeredCheckbox.checked ? parseInt(delayInput.value, 10) : 0;
            callApi('/api/launch_group', 'POST', { name: groupName, delay: delay });
        } else if (target.classList.contains('group-card-edit-btn')) {
            editingGroup = groupName;
            renderGroupsModalList();
            renderGroupEditor();
            showModal(groupsModal);
        }
    });

    // Create Profile Modal
    addProfileBtn.addEventListener('click', () => {
        copyFromSelect.innerHTML = '<option value="">-- Create Empty --</option>';
        appState.profiles.forEach(p => {
            const option = document.createElement('option');
            option.value = p.name;
            option.textContent = p.name;
            copyFromSelect.appendChild(option);
        });
        showModal(createProfileModal);
    });
    createProfileCancelBtn.addEventListener('click', () => hideModal(createProfileModal));
    createProfileConfirmBtn.addEventListener('click', () => {
        const name = newProfileNameInput.value.trim();
        const copy_from = copyFromSelect.value;
        if (!name) {
            showToast('Profile name cannot be empty.', 'error');
            return;
        }
        callApi('/api/create_profile', 'POST', { name, copy_from }).then(data => {
            if (data.success) {
                showToast(data.message);
                hideModal(createProfileModal);
                newProfileNameInput.value = '';
            } else {
                showToast(`Error: ${data.error}`, 'error');
            }
        });
    });

    // Main Actions
    launchSelectedBtn.addEventListener('click', () => {
        if (selectedProfiles.size === 0) return;
        const delay = staggeredCheckbox.checked ? parseInt(delayInput.value, 10) : 0;
        const payload = { profiles: Array.from(selectedProfiles), delay };
        callApi('/api/launch', 'POST', payload).then(data => {
            if (data.success) {
                showToast(`Attempting to launch ${data.launched.length} profiles...`, 'info');
            } else {
                showToast('Failed to launch profiles.', 'error');
            }
        });
    });

    killAllBtn.addEventListener('click', () => {
        if (confirm('Stop all running Sober sessions?')) {
            callApi('/api/kill_all', 'POST', {}).then(handleApiResponse);
        }
    });

    // Filters
    [searchBar, statusFilter, tagFilter].forEach(el => el.addEventListener('input', renderProfileList));

    // --- Context Menu Logic ---
    function showContextMenu(event, profileName) {
        event.preventDefault();
        currentProfileForContextMenu = profileName;
        hideContextMenu();
        const isMain = profileName === "Main Profile";
        contextMenu.innerHTML = `
            <ul>
                <li data-action="launch"><i class='bx bxs-rocket'></i>Launch</li>
                <li data-action="edit"><i class='bx bxs-edit-alt'></i>Edit Metadata</li>
                <li data-action="clone"><i class='bx bxs-copy-alt'></i>Clone</li>
                ${!isMain ? `<li data-action="rename"><i class='bx bxs-rename'></i>Rename</li>` : ''}
                ${!isMain ? `<li class="separator"></li><li data-action="delete"><i class='bx bxs-trash'></i>Delete</li>` : ''}
            </ul>`;
        contextMenu.style.display = 'block';
        contextMenu.style.left = `${event.pageX}px`;
        contextMenu.style.top = `${event.pageY}px`;
        document.addEventListener('click', hideContextMenu, { once: true });
    }

    function hideContextMenu() {
        contextMenu.style.display = 'none';
    }

    contextMenu.addEventListener('click', (e) => {
        const action = e.target.closest('li')?.dataset.action;
        if (!action) return;

        const profile = currentProfileForContextMenu;
        switch (action) {
            case 'launch':
                callApi('/api/launch', 'POST', { profiles: [profile] });
                break;
            case 'delete':
                openDeleteConfirmModal([profile]);
                break;
            case 'edit':
                openMetadataModal(profile);
                break;
            case 'rename':
                openNameInputModal('Rename Profile', `New name for "${profile}":`, (newName) => {
                    callApi('/api/rename_profile', 'POST', { old_name: profile, new_name: newName }).then(handleApiResponse);
                });
                break;
            case 'clone':
                openNameInputModal('Clone Profile', `Name for the clone of "${profile}":`, (newName) => {
                    callApi('/api/clone_profile', 'POST', { source_name: profile, new_name: newName }).then(handleApiResponse);
                });
                break;
        }
    });

    // --- Modal Logic ---

    // Generic Modal Hiding
    modalBackdrop.addEventListener('click', () => {
        document.querySelectorAll('.modal').forEach(modal => hideModal(modal));
    });

    // Metadata Modal
    function openMetadataModal(profileName) {
        currentProfileForContextMenu = profileName;
        const profile = appState.profiles.find(p => p.name === profileName);
        if (!profile) return;

        const metadata = profile.metadata || {};
        metadataModalTitle.textContent = `Edit: ${profileName}`;
        profileIconInput.value = metadata.icon || '';
        profileTagsInput.value = (metadata.tags || []).join(', ');
        showModal(metadataModal);
    }
    metadataCancelBtn.addEventListener('click', () => hideModal(metadataModal));
    metadataSaveBtn.addEventListener('click', () => {
        const icon = profileIconInput.value;
        const tags = profileTagsInput.value.split(',').map(t => t.trim()).filter(Boolean);
        const payload = { name: currentProfileForContextMenu, metadata: { icon, tags } };
        callApi('/api/update_metadata', 'POST', payload).then(data => {
            if (data.success) {
                showToast(data.message, 'success');
                hideModal(metadataModal);
            } else {
                showToast('Failed to save metadata.', 'error');
            }
        });
    });

    // Settings Modal
    settingsBtn.addEventListener('click', () => showModal(settingsModal));
    settingsCloseBtn.addEventListener('click', () => hideModal(settingsModal));

    // Delete Confirmation Modal
    function openDeleteConfirmModal(profiles) {
        profilesToDelete = profiles;
        deleteProfileList.innerHTML = `<ul>${profiles.map(p => `<li>${p}</li>`).join('')}</ul>`;
        showModal(deleteConfirmModal);
    }
    deleteCancelBtn.addEventListener('click', () => hideModal(deleteConfirmModal));
    deleteConfirmBtn.addEventListener('click', () => {
        callApi('/api/delete_profiles', 'POST', { profiles: profilesToDelete }).then(data => {
            if (data.success) {
                showToast(`${data.deleted} profiles deleted.`);
                selectedProfiles.clear();
            } else {
                showToast(`Error: ${data.errors.join(', ')}`, 'error');
            }
            hideModal(deleteConfirmModal);
        });
    });

    // Generic Name Input Modal
    function openNameInputModal(title, label, callback) {
        nameInputTitle.textContent = title;
        nameInputLabel.textContent = label;
        nameInputField.value = '';
        nameInputCallback = callback;
        showModal(nameInputModal);
        nameInputField.focus();
    }
    nameInputConfirmBtn.addEventListener('click', () => {
        if (nameInputField.value.trim() && nameInputCallback) {
            nameInputCallback(nameInputField.value.trim());
        }
        hideModal(nameInputModal);
    });
    nameInputCancelBtn.addEventListener('click', () => hideModal(nameInputModal));

    // Groups Management Modal
    createGroupBtn.addEventListener('click', () => {
        openNameInputModal('Create New Group', 'Group Name:', (newName) => {
            if (appState.groups[newName]) {
                showToast('A group with this name already exists.', 'error');
                return;
            }
            callApi('/api/save_group', 'POST', { name: newName, profiles: [] }).then(data => {
                if (data.success) {
                    editingGroup = newName;
                    renderGroupsModalList();
                    renderGroupEditor();
                    showModal(groupsModal);
                }
            });
        });
    });
    groupsModalCloseBtn.addEventListener('click', () => hideModal(groupsModal));

    function renderGroupsModalList() {
        groupsModalList.innerHTML = '';
        Object.keys(appState.groups).sort().forEach(name => {
            const item = document.createElement('div');
            item.className = 'group-list-item';
            item.textContent = name;
            item.dataset.groupName = name;
            if (name === editingGroup) {
                item.classList.add('selected');
            }
            item.addEventListener('click', () => {
                editingGroup = name;
                renderGroupsModalList();
                renderGroupEditor();
            });
            groupsModalList.appendChild(item);
        });
    }

    function renderGroupEditor() {
        if (!editingGroup || !appState.groups.hasOwnProperty(editingGroup)) {
            groupEditorContent.innerHTML = '<p>Select a group from the list to edit.</p>';
            return;
        }

        const groupProfiles = new Set(appState.groups[editingGroup]);
        const profilesHTML = appState.profiles
            .filter(p => p.name !== 'Main Profile')
            .map(p => `
                <label>
                    <input type="checkbox" data-profile-name="${p.name}" ${groupProfiles.has(p.name) ? 'checked' : ''}>
                    ${p.name}
                </label>
            `).join('');

        groupEditorContent.innerHTML = `
            <input type="text" id="group-name-input" value="${editingGroup}">
            <div class="profile-selection-list">${profilesHTML}</div>
            <button id="save-group-btn" class="btn-primary">Save Changes</button>
            <button id="delete-group-btn" class="btn-danger">Delete This Group</button>
        `;

        document.getElementById('save-group-btn').addEventListener('click', () => {
            const newName = document.getElementById('group-name-input').value.trim();
            if (!newName) {
                showToast('Group name cannot be empty.', 'error');
                return;
            }
            if (editingGroup !== newName && appState.groups.hasOwnProperty(newName)) {
                showToast(`Group '${newName}' already exists.`, 'error');
                return;
            }

            const selected = Array.from(document.querySelectorAll('.profile-selection-list input:checked'))
                .map(el => el.dataset.profileName);

            callApi('/api/save_group', 'POST', { name: newName, profiles: selected }).then(data => {
                if (data.success) {
                    if (editingGroup !== newName) {
                        callApi('/api/delete_group', 'POST', { name: editingGroup }).then(() => {
                            editingGroup = newName;
                        });
                    } else {
                        handleApiResponse(data);
                    }
                } else {
                    handleApiResponse(data);
                }
            });
        });

        document.getElementById('delete-group-btn').addEventListener('click', () => {
            if (confirm(`Are you sure you want to delete the group "${editingGroup}"?`)) {
                callApi('/api/delete_group', 'POST', { name: editingGroup }).then(data => {
                    if (data.success) {
                        handleApiResponse(data);
                        editingGroup = null;
                        renderGroupsModalList();
                        renderGroupEditor();
                    } else {
                        handleApiResponse(data);
                    }
                });
            }
        });
    }

    // --- Settings & Persistence ---
    function applyTheme(theme) {
        document.body.dataset.theme = theme;
        localStorage.setItem('theme', theme);
        themeToggle.checked = theme === 'dark';
    }

    function saveStaggeredSettings() {
        localStorage.setItem('staggeredEnabled', staggeredCheckbox.checked);
        localStorage.setItem('staggeredDelay', delayInput.value);
    }

    function loadStaggeredSettings() {
        staggeredCheckbox.checked = localStorage.getItem('staggeredEnabled') === 'true';
        delayInput.value = localStorage.getItem('staggeredDelay') || '5';
    }

    themeToggle.addEventListener('change', () => applyTheme(themeToggle.checked ? 'dark' : 'light'));
    staggeredCheckbox.addEventListener('change', saveStaggeredSettings);
    delayInput.addEventListener('input', saveStaggeredSettings);

    // --- Initial Application Load ---
    function initialize() {
        applyTheme(localStorage.getItem('theme') || 'light');
        loadStaggeredSettings();
        setView('profiles');
    }

    initialize();
});