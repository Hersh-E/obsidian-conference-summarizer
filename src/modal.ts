import { App, Modal, Setting, TFolder } from "obsidian";
import ConferenceSummarizerPlugin from "./main";
import { SummaryOptions } from "./summarizer";

export class SummaryModal extends Modal {
	private selectedFolder: string = "";
	private summaryNameInput: HTMLInputElement;
	private promptInput: HTMLTextAreaElement;
	private runButton: HTMLButtonElement;
	private progressDiv: HTMLDivElement;
	private errorDiv: HTMLDivElement;

	constructor(
		app: App,
		private plugin: ConferenceSummarizerPlugin,
		private onSubmit: (options: SummaryOptions) => Promise<void>,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("conference-summarizer-modal");

		contentEl.createEl("h2", { text: "Generate AI Summary" });

		// Folder selector
		new Setting(contentEl)
			.setName("Folder to summarize")
			.setDesc("Select which folder contains the files to process")
			.addDropdown((dropdown) => {
				this.populateFolderDropdown(dropdown);
				dropdown.onChange((value) => {
					this.selectedFolder = value;
				});
			});

		// Summary name
		new Setting(contentEl)
			.setName("Summary name")
			.setDesc("Name for the output summary file (without .md extension)")
			.addText((text) => {
				this.summaryNameInput = text.inputEl;
				text.setPlaceholder("My Conference Summary");
			});

		// Prompt
		new Setting(contentEl)
			.setName("Prompt")
			.setDesc("Instructions for the AI (leave empty to use default)")
			.addTextArea((text) => {
				this.promptInput = text.inputEl;
				text.setPlaceholder(this.plugin.settings.defaultPrompt);
				text.inputEl.rows = 6;
				text.inputEl.cols = 50;
			});

		// Error area (hidden initially)
		this.errorDiv = contentEl.createDiv("summary-error");
		this.errorDiv.style.display = "none";

		// Progress area (hidden initially)
		this.progressDiv = contentEl.createDiv("summary-progress");
		this.progressDiv.style.display = "none";

		// Run button
		new Setting(contentEl).addButton((btn) => {
			this.runButton = btn.buttonEl;
			btn.setButtonText("Generate Summary")
				.setCta()
				.onClick(() => this.handleSubmit());
		});
	}

	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}

	private populateFolderDropdown(dropdown: any): void {
		const folders = this.app.vault
			.getAllLoadedFiles()
			.filter((file) => file instanceof TFolder)
			.map((folder) => folder.path);

		// Add root folder option
		dropdown.addOption("", "/ (Root)");
		this.selectedFolder = "";

		// Add all other folders
		folders.forEach((folder) => {
			dropdown.addOption(folder, folder);
		});
	}

	showProgress(current: number, total: number, fileName: string): void {
		this.progressDiv.style.display = "block";
		const percentage = Math.round((current / total) * 100);
		this.progressDiv.innerHTML = `
			<div class="progress-bar">
				<div class="progress-fill" style="width: ${percentage}%"></div>
			</div>
			<div class="progress-text">Processing ${current} of ${total}: ${fileName}</div>
		`;
	}

	showError(error: string): void {
		this.errorDiv.style.display = "block";
		this.errorDiv.textContent = `Error: ${error}`;
	}

	hideError(): void {
		this.errorDiv.style.display = "none";
	}

	private async handleSubmit(): Promise<void> {
		this.hideError();

		// Validate inputs
		const summaryName = this.summaryNameInput.value.trim();
		if (!summaryName) {
			this.showError("Please enter a summary name");
			return;
		}

		// Disable button and show loading
		this.runButton.disabled = true;
		this.runButton.setText("Processing...");

		try {
			const prompt =
				this.promptInput.value.trim() ||
				this.plugin.settings.defaultPrompt;

			await this.onSubmit({
				folder: this.selectedFolder,
				summaryName: summaryName,
				prompt: prompt,
				model: this.plugin.settings.ollamaModel,
			});

			// Close modal on success
			this.close();
		} catch (error) {
			console.error("Summary generation failed:", error);
			const errorMessage =
				error instanceof Error
					? error.message
					: "Unknown error occurred";
			this.showError(errorMessage);
		} finally {
			// Re-enable button
			this.runButton.disabled = false;
			this.runButton.setText("Generate Summary");
		}
	}
}
