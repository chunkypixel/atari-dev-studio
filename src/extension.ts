// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';
import * as application from './application';
import * as converter from './converter';
import * as browser from './browser';
import * as wasmtime from './wasmtime';
import * as tags from "./tags";
import * as configuration from "./configuration";
import { WelcomePage } from './pages/welcome';
import { SpriteEditorPage } from './pages/spriteeditor';
import { LearningCenterPage } from './pages/learningcenter';
import './statusbar';

// Activation Events
// https://code.visualstudio.com/api/references/activation-events
// Activation will occur if a language is chosen or a command executed
// We can use "*" in activation events to run on startup (not always recommended)
// We can use eg. "onLanguage:7800basic" for specific activation

// this method is called when your extension is activated
// your extension is activated the very first time the command is executed
export async function activate(context: vscode.ExtensionContext) {
	// Pages
	let welcomePage = new WelcomePage();
	let spriteEditorPage = new SpriteEditorPage();
	let learningCenterPage = new LearningCenterPage();

	// Use the console to output diagnostic information (console.log) and errors (console.error)
	// This line of code will only be executed once when your extension is activated
	
	// Advise in compiler window we have started
	application.CompilerOutputChannel.show();
	application.WriteToCompilerTerminal(`Extension ${application.DisplayName} (${application.Version}) is now active!`);
    application.WriteToCompilerTerminal(`- Location: '${application.Path}'`);

	// The command has been defined in the package.json file
	// Now provide the implementation of the command with registerCommand
	// The commandId parameter must match the command field in package.json

	// Welcome
	const openWelcomePage = vscode.commands.registerCommand('extension.openWelcomePage', () => {
		console.log('User activated command "extension.openWelcomePage"');
		welcomePage.openPage(context);
	});
	// SpriteEditor
	const openSpriteEditorPage = vscode.commands.registerCommand('extension.openSpriteEditorPage', () => {
		console.log('User activated command "extension.openSpriteEditorPage"');
		spriteEditorPage.openPage(context);
	});
	// LearningCenter
	const openLearningCenterPage = vscode.commands.registerCommand('extension.openLearningCenterPage', () => {
		console.log('User activated command "extension.openLearningCenterPage"');
		learningCenterPage.openPage(context);
	});
	// 2600 editors
	const openPlayerPalPage = vscode.commands.registerCommand('extension.openPlayerPalPage', () => {
		console.log('User activated command "extension.openPlayerPalPage"');
	    browser.OpenUrlInBrowser('https://alienbill.com/2600/playerpalnext.html');
	});
	const openAtariBackgroundBuilderPage = vscode.commands.registerCommand('extension.openAtariBackgroundBuilderPage', () => {
		console.log('User activated command "extension.openAtariBackgroundBuilderPage"');
		browser.OpenUrlInBrowser('https://alienbill.com/2600/atari-background-builder');
	});
	const openRTbBSpriteEditorPage = vscode.commands.registerCommand('extension.openRTbBSpriteEditorPage', () => {
		console.log('User activated command "extension.openRTbBSpriteEditorPage"');
		browser.OpenUrlInBrowser('https://www.randomterrain.com/2600bbsprite.html');
	});
	// Build
	// Note: apparently the fileUri can be supplied via the command line but we are not going to use it
	const buildGame = vscode.commands.registerCommand('extension.buildGame', async (fileUri: vscode.Uri) => {
		console.log('User activated command "extension.buildGame"');
		await application.BuildGameAsync();
	});
	const buildGameAndRun = vscode.commands.registerCommand('extension.buildGameAndRun', async (fileUri: vscode.Uri) => {
		console.log('User activated command "extension.buildGameAndRun"');
		await application.BuildGameAndRunAsync();
	});
	const killBuildGame = vscode.commands.registerCommand('extension.killBuildGame', () => {
		console.log('User activated command "extension.killBuildGame"');
		application.KillBuildGame();		
	});

	// SpriteEditor
	const openSpriteEditorFile = vscode.commands.registerCommand('extension.openSpriteEditorFile', async (fileUri: vscode.Uri) => {
		console.log('User activated command "extension.openSpriteEditorFile"');		
		spriteEditorPage.openPage(context, fileUri);
	});

	// Launcher
	const launchBinaryFileTo7800GD = vscode.commands.registerCommand('extension.launchBinaryFileTo7800GD', async (fileUri: vscode.Uri) => {
		console.log('User activated command "extension.launchBinaryFileTo7800GD"');
		await application.LaunchBinaryFileTo7800GDAsync(fileUri);
	});
// Launcher
	const launchBinaryFileTo7800Emulator = vscode.commands.registerCommand('extension.launchBinaryFileToA7800Emulator', async (fileUri: vscode.Uri) => {
		console.log('User activated command "extension.launchBinaryFileToA7800Emulator"');
		await application.LaunchBinaryFileToA7800EmulatorAsync(fileUri);
	});
	// Settings
	const openAtariDevStudioSettings = vscode.commands.registerCommand('extension.openAtariDevStudioSettings', async (fileUri: vscode.Uri) => {
		console.log('User activated command "extension.openAtariDevStudioSettings"');
		vscode.commands.executeCommand('workbench.action.openSettings', '@ext:chunkypixel.atari-dev-studio');
	});
	// Conversion
	const convertPngsInFolderFromExplorer = vscode.commands.registerCommand('extension.convertPngsInFolderFromExplorer', async (uri: vscode.Uri) => {
		console.log('User activated command "extension.convertPngsInFolderFromExplorer"');
		await converter.PromptUserToProcessPngsInFolder(uri);
	});

	// Build (touchbar)
	// Note: apparently the fileUri can be supplied via the command line but we are not going to use it
	const touchbarBuildGame = vscode.commands.registerCommand('extension.touchbar.buildGame', async (fileUri: vscode.Uri) => {
		console.log('User activated command "extension.touchbar.buildGame"');
		await application.BuildGameAsync();
	});
	const touchbarBuildGameAndRun = vscode.commands.registerCommand('extension.touchbar.buildGameAndRun', async (fileUri: vscode.Uri) => {
		console.log('User activated command "extension.touchbar.buildGameAndRun"');
		await application.BuildGameAndRunAsync();
	});

	// ContextHelp
	const openContextHelp = vscode.commands.registerCommand('extension.openContextHelp', () => {
		console.log('User activated command "extension.openContextHelp"');
		application.OpenContextHelp();
	});

	// Subscriptions (register)
	context.subscriptions.push(openWelcomePage);
	context.subscriptions.push(openSpriteEditorPage);
	context.subscriptions.push(buildGame);
	context.subscriptions.push(buildGameAndRun);
	context.subscriptions.push(killBuildGame);
	context.subscriptions.push(openSpriteEditorFile);
	context.subscriptions.push(launchBinaryFileTo7800GD);
	context.subscriptions.push(launchBinaryFileTo7800Emulator);
	context.subscriptions.push(openAtariDevStudioSettings);
	// Subscriptions (touchbar)
	context.subscriptions.push(touchbarBuildGame);
	context.subscriptions.push(touchbarBuildGameAndRun);
	// Subscriptions (document)
	context.subscriptions.push(
		// scan for ADS definitions
		vscode.workspace.onDidOpenTextDocument((document) => {
			tags.ScanDocumentForADSLanguageTag(document);
		})
	);
	context.subscriptions.push(
		// check if user has changed language
		vscode.workspace.onDidSaveTextDocument((document) => {
			tags.ScanDocumentForADSLanguageTag(document);
		})
	);
	// Validate settins on save
	context.subscriptions.push(
		vscode.workspace.onDidChangeConfiguration(async (event) => {
			await configuration.ValidateCustomFoldersConfigurationEntry(event);
		})
	);

	// Register the mouse-over hover providers
	await runStartupStep('RegisterHoverProviders', () => application.RegisterHoverProvidersAsync(context));
	await runStartupStep('RegisterContextHelps', () => application.RegisterContextHelpsAsync(context));

	// Register region folding providers
	await runStartupStep('RegisterFoldingProviders', () => application.RegisterFoldingProvidersAsync(context));

	// Register intellisence features
	await runStartupStep('RegisterDocumentSymbolProviders', () => application.RegisterDocumentSymbolProvidersAsync(context));
	await runStartupStep('RegisterDefinitionProviders', () => application.RegisterDefinitionProvidersAsync(context));
	await runStartupStep('RegisterReferenceProviders', () => application.RegisterReferenceProvidersAsync(context));
	await runStartupStep('RegisterCompletionProviders', () => application.RegisterCompletionProvidersAsync(context));

	// Check active documents
	// Transfer old settings
	await runStartupStep('TransferFolderToCustomFolders', () => configuration.TransferFolderToCustomFolders(context));
	// Opening a samples folder? (on restart)
	await runStartupStep('ValidateOpenSamplesFileOnRestart', () => configuration.ValidateOpenSamplesFileOnRestart(context));
	// Validate any open documents (for setting language)
	await runStartupStep('ValidateOpenDocumentsOnStartup', () => application.ValidateOpenDocumentsOnStartup(context));

	// Housekeeping
	// install on startup (as required)
	await runStartupStep('ValidateAndInstallWasmtime', () => wasmtime.ValidateAndInstallWasmtime());
	// Show welcome messages
	await runStartupStep('ShowStartupMessages', () => application.ShowStartupMessages(context));
}

// Run a startup step, reporting (rather than propagating) any failure so later steps still run
async function runStartupStep(name: string, step: () => any): Promise<void> {
	try {
		await step();
	} catch (error) {
		const message = (error instanceof Error) ? error.message : String(error);
		application.WriteToCompilerTerminal(`- WARNING: Startup step '${name}' failed: ${message}`);
		console.error(`Startup step '${name}' failed`, error);
	}
}

// this method is called when your extension is deactivated
export function deactivate() {}
