"use strict";
import { promisify } from 'util';
import * as application from './application';
import * as configration from './configuration';
const cp = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

// Promisify exec/execFile for async/await usage
const execPromise = promisify(cp.exec);
const execFilePromise = promisify(cp.execFile);

// Max time to wait for 'wasmtime --version' (cold starts/antivirus scans can be slow)
const VERSION_CHECK_TIMEOUT_MS = 15000;

type WasmtimeProbeFailure = { found: false; notFound: boolean; detail: string };
type WasmtimeProbeResult =
    | { found: true; version: string; executable: string }
    | WasmtimeProbeFailure;

export async function ValidateAndInstallWasmtime(): Promise<void> {
    // Process?
    var config = configration.GetAtariDevStudioConfiguration();
    if (!config.get<boolean>(`application.configuration.doWasmtimeCheck`))  {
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
    let lastFailure = onPath as WasmtimeProbeFailure;
    for (const executable of getKnownWasmtimeLocations()) {
        if (!fs.existsSync(executable)) continue;

        const probe = await probeWasmtime(executable);
        if (probe.found) {
            // Make it available to compilers launched from this extension host
            const folder = path.dirname(executable);
            process.env.PATH = `${folder}${path.delimiter}${process.env.PATH ?? ''}`;
            application.WriteToCompilerTerminal(`- ${probe.version} installed (found at '${executable}')`);
            application.WriteToCompilerTerminal(`  NOTE: Wasmtime is not on the PATH VS Code was started with; '${folder}' has been added for this session. Restart VS Code (or your machine) if builds cannot find it.`);
            return;
        }
        lastFailure = probe as WasmtimeProbeFailure;
    }

    // Present but failed to run (timeout, permissions, etc.)? Report rather than reinstall
    if (!lastFailure.notFound) {
        application.WriteToCompilerTerminal(`- WARNING: Unable to validate Wasmtime: ${lastFailure.detail}`);
        application.WriteToCompilerTerminal(`  Skipping automatic installation. Check your Wasmtime installation or download it manually from https://wasmtime.dev/.`);
        return;
    }

    // No! prepare to install it
    let command: string;
    if (application.IsLinux || application.IsMacOS) {
        // Install script using curl
        command = 'curl https://wasmtime.dev/install.sh -sSf | bash';

    } else if (application.IsWindows) {
        // Get Windows version
        const majorVersion = parseInt(application.OSRelease.split('.')[0], 10);
        const buildNumber = parseInt(application.OSRelease.split('.')[2] || '0', 10);

        // Windows 7 (6.1), Windows 10 (10.0, build < 22000), Windows 11 (10.0, build >= 22000)
        if (majorVersion === 6 && application.OSRelease.startsWith('6.1')) {
            // Windows 7: winget not supported
            application.WriteToCompilerTerminal('Wasmtime automated installation (via winget) is not supported on Windows 7. Download and install manually from https://wasmtime.dev/.');
            return;
        } else if (majorVersion >= 10) {
            // Windows 10 or 11: use winget
            command = 'winget install --id=BytecodeAlliance.Wasmtime --silent --accept-package-agreements --accept-source-agreements';
        } else {
            // Unknown/unsupported Windows version
            application.WriteToCompilerTerminal('Wasmtime installation may not supported on this Windows version. Download and install manually from https://wasmtime.dev/.');
            return;
        }
    } else {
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
    } catch (error) {
        if (application.IsMacOS) {
            application.WriteToCompilerTerminal(`Failed to install Wasmtime: ${(error as Error).message}. Ensure Homebrew is installed[](https://brew.sh/) or that the curl install script completed successfully. Alternatively, download and install manually from https://wasmtime.dev/.`);
        } else {
            application.WriteToCompilerTerminal(`Failed to install Wasmtime: ${(error as Error).message}. Download and install manually from https://wasmtime.dev/.`);
        }
    }
}

async function probeWasmtime(executable: string): Promise<WasmtimeProbeResult> {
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

    } catch (error: any) {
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

function getKnownWasmtimeLocations(): string[] {
    const home = os.homedir();
    if (application.IsWindows) {
        const locations: string[] = [];
        for (const programFiles of [process.env['ProgramFiles'], process.env['ProgramW6432'], 'C:\\Program Files']) {
            if (programFiles) locations.push(path.join(programFiles, 'Wasmtime', 'bin', 'wasmtime.exe'));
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
