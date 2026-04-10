import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import ConferenceSummarizerPlugin from "./main";
import { OllamaClient } from "./ollama";

export interface ConferenceSummarizerSettings {
	ollamaUrl: string;
	ollamaModel: string;
	defaultPrompt: string;
	outputFolder: string;
	temperature: number;
	timeout: number;
}

export const DEFAULT_SETTINGS: ConferenceSummarizerSettings = {
	ollamaUrl: "http://localhost:11434",
	ollamaModel: "qwen3:4b",
	defaultPrompt:
		"Please summarize the key points from this document. Focus on main ideas, important details, and actionable insights.",
	outputFolder: "",
	temperature: 0.7,
	timeout: 120000,
};

export class ConferenceSummarizerSettingTab extends PluginSettingTab {
	plugin: ConferenceSummarizerPlugin;

	constructor(app: App, plugin: ConferenceSummarizerPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;

		containerEl.empty();

		containerEl.createEl("h2", { text: "Conference Summarizer Settings" });

		new Setting(containerEl)
			.setName("Ollama URL")
			.setDesc(
				"The URL where Ollama is running (e.g., http://localhost:11434)",
			)
			.addText((text) =>
				text
					.setPlaceholder("http://localhost:11434")
					.setValue(this.plugin.settings.ollamaUrl)
					.onChange(async (value) => {
						this.plugin.settings.ollamaUrl = value;
						await this.plugin.saveSettings();
						this.plugin.initializeOllamaClient();
					}),
			)
			.addButton((button) =>
				button.setButtonText("Test Connection").onClick(async () => {
					await this.testConnection();
				}),
			);

		new Setting(containerEl)
			.setName("Ollama Model")
			.setDesc(
				"The model to use for summarization (e.g., llama2, mistral, neural-chat)",
			)
			.addText((text) =>
				text
					.setPlaceholder("llama2")
					.setValue(this.plugin.settings.ollamaModel)
					.onChange(async (value) => {
						this.plugin.settings.ollamaModel = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Default Prompt")
			.setDesc("The default prompt template for summarization")
			.addTextArea((text) => {
				text.setPlaceholder("Enter default prompt...")
					.setValue(this.plugin.settings.defaultPrompt)
					.onChange(async (value) => {
						this.plugin.settings.defaultPrompt = value;
						await this.plugin.saveSettings();
					});
				text.inputEl.rows = 6;
				text.inputEl.cols = 50;
			});

		new Setting(containerEl)
			.setName("Output Folder")
			.setDesc(
				"Folder where summaries will be saved (leave empty for root)",
			)
			.addText((text) =>
				text
					.setPlaceholder("summaries")
					.setValue(this.plugin.settings.outputFolder)
					.onChange(async (value) => {
						this.plugin.settings.outputFolder = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Temperature")
			.setDesc("LLM temperature (0 = deterministic, 1 = creative)")
			.addSlider((slider) =>
				slider
					.setLimits(0, 1, 0.1)
					.setValue(this.plugin.settings.temperature)
					.setDynamicTooltip()
					.onChange(async (value) => {
						this.plugin.settings.temperature = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Timeout")
			.setDesc("Request timeout in milliseconds")
			.addText((text) =>
				text
					.setPlaceholder("120000")
					.setValue(String(this.plugin.settings.timeout))
					.onChange(async (value) => {
						const timeout = parseInt(value);
						if (!isNaN(timeout) && timeout > 0) {
							this.plugin.settings.timeout = timeout;
							await this.plugin.saveSettings();
						}
					}),
			);
	}

	async testConnection(): Promise<void> {
		const client = new OllamaClient(this.plugin.settings.ollamaUrl);
		try {
			const connected = await client.checkConnection();
			if (connected) {
				new Notice("Successfully connected to Ollama!");
				try {
					const models = await client.listModels();
					if (models.length > 0) {
						new Notice(
							`Available models: ${models.join(", ")}`,
							5000,
						);
					}
				} catch (error) {
					console.error("Failed to list models:", error);
				}
			} else {
				new Notice("Cannot connect to Ollama. Is it running?", 5000);
			}
		} catch (error) {
			const errorMessage =
				error instanceof Error ? error.message : String(error);
			new Notice(`Connection error: ${errorMessage}`, 5000);
		}
	}
}
