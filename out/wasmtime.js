"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ValidateAndInstallWasmtime = ValidateAndInstallWasmtime;
const util_1 = require("util");
const application = __importStar(require("./application"));
const configration = __importStar(require("./configuration"));
const cp = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
// Promisify exec/execFile for async/await usage
const execPromise = (0, util_1.promisify)(cp.exec);
const execFilePromise = (0, util_1.promisify)(cp.execFile);
// Max time to wait for 'wasmtime --version' (cold starts/antivirus scans can be slow)
const VERSION_CHECK_TIMEOUT_MS = 15000;
async function ValidateAndInstallWasmtime() {
    // Process?
    var config = configration.GetAtariDevStudioConfiguration();
    if (!config.get(`application.configuration.doWasmtimeCheck`)) {
        application.WriteToCompilerTerminal(`- Wasmtime validation has been turned off in the Settings.`);
        return;
    }
    // First, check if Wasmtime is already installed (on PATH)
    const onPath = await probeWasmtime('wasmtime');
    if (onPath.found) {
        application.WriteToCompilerTerminal(`- ${onPath.version} installed`);
        return;
    }
    // Not runnable from PATH - check the known install locations. The PATH VS Code
    // inherited can be stale (e.g. VS Code restarted itself after an update, or on
    // macOS/Linux the login shell environment could not be resolved in time).
    let lastFailure = onPath;
    for (const executable of getKnownWasmtimeLocations()) {
        if (!fs.existsSync(executable))
            continue;
        const probe = await probeWasmtime(executable);
        if (probe.found) {
            // Make it available to compilers launched from this extension host
            const folder = path.dirname(executable);
            process.env.PATH = `${folder}${path.delimiter}${process.env.PATH ?? ''}`;
            application.WriteToCompilerTerminal(`- ${probe.version} installed (found at '${executable}')`);
            application.WriteToCompilerTerminal(`  NOTE: Wasmtime is not on the PATH VS Code was started with; '${folder}' has been added for this session. Restart VS Code (or your machine) if builds cannot find it.`);
            return;
        }
        lastFailure = probe;
    }
    // Present but failed to run (timeout, permissions, etc.)? Report rather than reinstall
    if (!lastFailure.notFound) {
        application.WriteToCompilerTerminal(`- WARNING: Unable to validate Wasmtime: ${lastFailure.detail}`);
        application.WriteToCompilerTerminal(`  Skipping automatic installation. Check your Wasmtime installation or download it manually from https://wasmtime.dev/.`);
        return;
    }
    // No! prepare to install it
    let command;
    if (application.IsLinux || application.IsMacOS) {
        // Install script using curl
        command = 'curl https://wasmtime.dev/install.sh -sSf | bash';
    }
    else if (application.IsWindows) {
        // Get Windows version
        const majorVersion = parseInt(application.OSRelease.split('.')[0], 10);
        const buildNumber = parseInt(application.OSRelease.split('.')[2] || '0', 10);
        // Windows 7 (6.1), Windows 10 (10.0, build < 22000), Windows 11 (10.0, build >= 22000)
        if (majorVersion === 6 && application.OSRelease.startsWith('6.1')) {
            // Windows 7: winget not supported
            application.WriteToCompilerTerminal('Wasmtime automated installation (via winget) is not supported on Windows 7. Download and install manually from https://wasmtime.dev/.');
            return;
        }
        else if (majorVersion >= 10) {
            // Windows 10 or 11: use winget
            command = 'winget install --id=BytecodeAlliance.Wasmtime --silent --accept-package-agreements --accept-source-agreements';
        }
        else {
            // Unknown/unsupported Windows version
            application.WriteToCompilerTerminal('Wasmtime installation may not supported on this Windows version. Download and install manually from https://wasmtime.dev/.');
            return;
        }
    }
    else {
        application.WriteToCompilerTerminal('Wasmtime installation may not be supported on this platform. Download and install manually from https://wasmtime.dev/');
        return;
    }
    // Execute the installation
    application.WriteToCompilerTerminal(`- Wasmtime not found (${lastFailure.detail})`);
    application.WriteToCompilerTerminal();
    application.WriteToCompilerTerminal('Attempting to install Wasmtime. This may take a few minutes...');
    try {
        const { stdout, stderr } = await execPromise(command, { cwd: undefined, shell: true });
        if (stderr) {
            // NOTE: stderr is verbose and really unnecessary for our use (e.g., cmd progress bars)
            //application.WriteToCompilerTerminal(stderr);
        }
        if (stdout) {
            // NOTE: includes a list of files unpacked (linux) so will leave for now
            application.WriteToCompilerTerminal(stdout);
        }
        application.WriteToCompilerTerminal('Wasmtime installation complete! Depending on your operating system you may need to restart VS Code or your machine for changes to take effect.');
    }
    catch (error) {
        if (application.IsMacOS) {
            application.WriteToCompilerTerminal(`Failed to install Wasmtime: ${error.message}. Ensure Homebrew is installed[](https://brew.sh/) or that the curl install script completed successfully. Alternatively, download and install manually from https://wasmtime.dev/.`);
        }
        else {
            application.WriteToCompilerTerminal(`Failed to install Wasmtime: ${error.message}. Download and install manually from https://wasmtime.dev/.`);
        }
    }
}
async function probeWasmtime(executable) {
    try {
        // Run directly (no shell) so errors come from the process itself
        const { stdout } = await execFilePromise(executable, ['--version'], {
            timeout: VERSION_CHECK_TIMEOUT_MS,
            windowsHide: true
        });
        const version = String(stdout).trim();
        if (version.toLowerCase().includes('wasmtime')) {
            return { found: true, version: version, executable: executable };
        }
        return { found: false, notFound: false, detail: `'${executable} --version' returned unexpected output: '${version}'` };
    }
    catch (error) {
        // Executable could not be located
        if (error?.code === 'ENOENT') {
            return { found: false, notFound: true, detail: `'${executable}' was not found on the PATH` };
        }
        // Timed out
        if (error?.killed) {
            return { found: false, notFound: false, detail: `'${executable} --version' timed out after ${VERSION_CHECK_TIMEOUT_MS / 1000}s` };
        }
        // Anything else (non-zero exit, permissions, etc.)
        const stderr = String(error?.stderr ?? '').trim();
        const code = error?.code !== undefined ? ` (code ${error.code})` : '';
        return { found: false, notFound: false, detail: `${error?.message ?? error}${code}${stderr ? ` - ${stderr}` : ''}` };
    }
}
function getKnownWasmtimeLocations() {
    const home = os.homedir();
    if (application.IsWindows) {
        const locations = [];
        for (const programFiles of [process.env['ProgramFiles'], process.env['ProgramW6432'], 'C:\\Program Files']) {
            if (programFiles)
                locations.push(path.join(programFiles, 'Wasmtime', 'bin', 'wasmtime.exe'));
        }
        if (process.env['LOCALAPPDATA']) {
            // winget portable installs link here
            locations.push(path.join(process.env['LOCALAPPDATA'], 'Microsoft', 'WinGet', 'Links', 'wasmtime.exe'));
        }
        locations.push(path.join(home, '.wasmtime', 'bin', 'wasmtime.exe'));
        return [...new Set(locations)];
    }
    // Linux/macOS (install script default, then Homebrew)
    return [
        path.join(process.env['WASMTIME_HOME'] ?? path.join(home, '.wasmtime'), 'bin', 'wasmtime'),
        '/opt/homebrew/bin/wasmtime',
        '/usr/local/bin/wasmtime'
    ];
}
//# sourceMappingURL=wasmtime.js.map