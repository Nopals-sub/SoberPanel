// electron-main.js
// Script utama untuk menjalankan aplikasi sebagai aplikasi desktop Electron.

const { app, BrowserWindow } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow;
let pythonServerProcess;

// Fungsi untuk membuat jendela utama aplikasi.
function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 800,
        webPreferences: {
            nodeIntegration: false, // Penting untuk keamanan
            contextIsolation: true, // Penting untuk keamanan
        },
        icon: path.join(__dirname, 'icon.png') // Anda bisa menambahkan file icon.png nanti
    });

    // Muat file index.html ke dalam jendela.
    mainWindow.loadFile('index.html');

    // Buka DevTools untuk debugging (opsional, bisa dihapus nanti)
    // mainWindow.webContents.openDevTools();
}

// Fungsi untuk memulai server backend Python.
function startPythonServer() {
    // Menentukan perintah untuk menjalankan Python.
    // Gunakan 'python3' untuk Linux/macOS, atau 'python' jika itu perintah di sistem Anda.
    const pythonExecutable = process.platform === 'win32' ? 'python' : 'python3';
    
    // Path ke script main.py Anda.
    const scriptPath = path.join(__dirname, 'main.py');

    // Menjalankan script Python sebagai child process.
    pythonServerProcess = spawn(pythonExecutable, [scriptPath]);

    console.log('Starting Python backend server...');

    // Menampilkan output dari server Python di console Electron (berguna untuk debug).
    pythonServerProcess.stdout.on('data', (data) => {
        console.log(`[Python Server]: ${data}`);
    });

    pythonServerProcess.stderr.on('data', (data) => {
        console.error(`[Python Server Error]: ${data}`);
    });

    pythonServerProcess.on('close', (code) => {
        console.log(`Python server process exited with code ${code}`);
    });
}

// Event ini akan terpanggil saat Electron selesai inisialisasi.
app.whenReady().then(() => {
    // Pertama, jalankan server Python.
    startPythonServer();

    // Kemudian, buat jendela aplikasi.
    createWindow();

    app.on('activate', () => {
        // Untuk macOS, jika tidak ada jendela yang terbuka, buat satu saat ikon di-klik.
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

// Event ini terpanggil saat semua jendela ditutup.
app.on('window-all-closed', () => {
    // Di non-macOS, menutup semua jendela biasanya akan menutup aplikasi.
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// Event ini terpanggil sebelum aplikasi ditutup.
app.on('will-quit', () => {
    // Pastikan server Python juga ikut mati saat aplikasi ditutup.
    if (pythonServerProcess) {
        console.log('Stopping Python backend server...');
        pythonServerProcess.kill();
    }
});