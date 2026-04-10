import { Notice, Plugin, TFile } from "obsidian";
import {
	DEFAULT_SETTINGS,
	ConferenceSummarizerSettings,
	ConferenceSummarizerSettingTab,
} from "./settings";
import { OllamaClient } from "./ollama";
import { Summarizer, SummaryOptions } from "./summarizer";
import { SummaryModal } from "./modal";

export default class ConferenceSummarizerPlugin extends Plugin {
	settings: ConferenceSummarizerSettings;
	ollamaClient: OllamaClient;

	async onload() {
		await this.loadSettings();

		// Initialize Ollama client
		this.initializeOllamaClient();

		// Add ribbon icon
		this.addRibbonIcon(
			"brain",
			"Generate AI Summary",
			(evt: MouseEvent) => {
				this.openSummaryModal();
			},
		);

		// Add command for command palette
		this.addCommand({
			id: "open-summary-modal",
			name: "Generate AI Summary",
			callback: () => {
				this.openSummaryModal();
			},
		});

		// Add settings tab
		this.addSettingTab(new ConferenceSummarizerSettingTab(this.app, this));
	}

	onunload() {
		// Cleanup if needed
	}

	initializeOllamaClient() {
		this.ollamaClient = new OllamaClient(this.settings.ollamaUrl);
	}

	private openSummaryModal() {
		new SummaryModal(this.app, this, async (options: SummaryOptions) => {
			await this.runSummarization(options);
		}).open();
	}

	private async runSummarization(options: SummaryOptions): Promise<void> {
		console.log("=== Starting summarization ===");
		console.log("Options:", options);
		console.log("Settings:", this.settings);

		// Validate Ollama connection first
		console.log("Checking Ollama connection at:", this.settings.ollamaUrl);
		const connected = await this.ollamaClient.checkConnection();
		console.log("Connection result:", connected);

		if (!connected) {
			console.error("Ollama connection failed");
			new Notice(
				"Cannot connect to Ollama. Please check that Ollama is running and the URL in settings is correct.",
				8000,
			);
			throw new Error("Ollama connection failed");
		}

		// Find the modal to update progress
		let currentModal: SummaryModal | null = null;
		const modals = document.querySelectorAll(
			".conference-summarizer-modal",
		);
		if (modals.length > 0) {
			// Get the modal component (a bit hacky, but works)
			currentModal = (this.app as any).workspace.activeLeaf?.view?.modal;
		}

		const summarizer = new Summarizer(
			this.app,
			this.ollamaClient,
			this.settings,
			(current: number, total: number, fileName: string) => {
				console.log(`Progress: ${current}/${total} - ${fileName}`);
				// Update progress in the modal if it's still open
				if (currentModal && currentModal instanceof SummaryModal) {
					currentModal.showProgress(current, total, fileName);
				}
			},
		);

		try {
			console.log("Calling summarizer.summarizeFolder...");
			const outputPath = await summarizer.summarizeFolder(options);
			console.log("Summarization complete! Output path:", outputPath);

			new Notice(`Summary saved to ${outputPath}`);

			// Open the summary file
			console.log("Opening file...");
			const file = this.app.vault.getAbstractFileByPath(outputPath);
			console.log("File found:", file);
			if (file instanceof TFile) {
				const leaf = this.app.workspace.getLeaf(false);
				await leaf.openFile(file);
				console.log("File opened successfully");
			}
			console.log("=== Summarization complete ===");
		} catch (error) {
			console.error("=== Summarization failed ===");
			console.error(error);
			throw error; // Re-throw to be caught by modal
		}
	}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<ConferenceSummarizerSettings>,
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
