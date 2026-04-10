import { App, TFile } from "obsidian";
import { OllamaClient } from "./ollama";
import { ConferenceSummarizerSettings } from "./settings";

export interface SummaryOptions {
	folder: string;
	summaryName: string;
	prompt: string;
	model: string;
}

export class Summarizer {
	constructor(
		private app: App,
		private ollamaClient: OllamaClient,
		private settings: ConferenceSummarizerSettings,
		private onProgress: (
			current: number,
			total: number,
			fileName: string,
		) => void,
	) {}

	async summarizeFolder(options: SummaryOptions): Promise<string> {
		// 1. Get all files in folder
		const files = await this.getFilesInFolder(options.folder);

		if (files.length === 0) {
			throw new Error("No markdown files found in selected folder");
		}

		// 2. Summarize each file
		const summaries = new Map<string, string>();

		for (let i = 0; i < files.length; i++) {
			const file = files[i];
			if (!file) continue;

			this.onProgress(i + 1, files.length, file.name);

			try {
				const summary = await this.summarizeFile(
					file,
					options.prompt,
					options.model,
				);
				summaries.set(file.name, summary);
			} catch (error) {
				console.error(`Failed to summarize ${file.name}:`, error);
				const errorMessage =
					error instanceof Error ? error.message : String(error);
				summaries.set(file.name, `Error: ${errorMessage}`);
			}
		}

		// 3. Merge all summaries into final document
		const finalSummary = await this.mergeSummaries(
			summaries,
			options.prompt,
			options.model,
		);

		// 4. Save to vault
		const outputPath = this.buildOutputPath(options.summaryName);

		try {
			await this.app.vault.create(outputPath, finalSummary);
		} catch (error) {
			if (
				error instanceof Error &&
				error.message.includes("already exists")
			) {
				const file = this.app.vault.getAbstractFileByPath(outputPath);
				if (file instanceof TFile) {
					await this.app.vault.modify(file, finalSummary);
				}
			} else {
				throw error;
			}
		}

		return outputPath;
	}

	private async getFilesInFolder(folderPath: string): Promise<TFile[]> {
		const allFiles = this.app.vault.getMarkdownFiles();

		// Normalize folder path
		const normalizedPath =
			folderPath === "/" || folderPath === "" ? "" : folderPath;

		return allFiles.filter((file) => {
			if (normalizedPath === "") {
				// Root folder - only files directly in root
				return !file.path.includes("/");
			} else {
				// Specific folder - files in that folder (not subfolders)
				const pathWithSlash = normalizedPath + "/";
				return (
					file.path.startsWith(pathWithSlash) &&
					!file.path.substring(pathWithSlash.length).includes("/")
				);
			}
		});
	}

	private async summarizeFile(
		file: TFile,
		prompt: string,
		model: string,
	): Promise<string> {
		const content = await this.app.vault.read(file);

		const fullPrompt = `Please respond in English only.\n\n${prompt}\n\nFile: ${file.name}\n\nContent:\n${content}`;

		const summary = await this.ollamaClient.generate({
			model: model,
			prompt: fullPrompt,
			options: {
				temperature: this.settings.temperature,
			},
		});

		return summary;
	}

	private async mergeSummaries(
		summaries: Map<string, string>,
		originalPrompt: string,
		model: string,
	): Promise<string> {
		// Build combined summary document
		let combinedText = `# Combined Insights\n\n`;
		combinedText += `**Original Prompt:** ${originalPrompt}\n\n`;
		combinedText += `**Number of Files Processed:** ${summaries.size}\n\n`;
		combinedText += `---\n\n`;

		for (const [fileName, summary] of summaries) {
			combinedText += `## ${fileName}\n\n${summary}\n\n`;
		}

		// Send to Ollama for final synthesis
		const mergePrompt = `
Please respond in English only.

You are synthesizing multiple document summaries into one cohesive final summary.

Original user prompt: ${originalPrompt}

Individual summaries:
${combinedText}

Please create a comprehensive final summary that:
1. Synthesizes the key insights from all documents
2. Identifies common themes and patterns
3. Highlights unique or contradictory information
4. Provides actionable takeaways based on the collective information

Format your response as a well-structured summary with clear sections.
`;

		const finalSummary = await this.ollamaClient.generate({
			model: model,
			prompt: mergePrompt,
			options: {
				temperature: this.settings.temperature,
			},
		});

		// Format final output
		const timestamp = new Date().toISOString();
		return `# Final Summary\n\nGenerated: ${timestamp}\n\n${finalSummary}\n\n---\n\n${combinedText}`;
	}

	private buildOutputPath(summaryName: string): string {
		const outputFolder = this.settings.outputFolder;
		const fileName = summaryName.endsWith(".md")
			? summaryName
			: `${summaryName}.md`;

		if (outputFolder === "" || outputFolder === "/") {
			return fileName;
		} else {
			return `${outputFolder}/${fileName}`;
		}
	}
}
