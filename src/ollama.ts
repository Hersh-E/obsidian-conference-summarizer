export interface OllamaGenerateRequest {
	model: string;
	prompt: string;
	stream?: boolean;
	options?: {
		temperature?: number;
		num_predict?: number;
		enable_thinking?: boolean;
	};
}

export interface OllamaGenerateResponse {
	model: string;
	response: string;
	done: boolean;
}

export interface OllamaModel {
	name: string;
	modified_at: string;
	size: number;
}

export interface OllamaTagsResponse {
	models: OllamaModel[];
}

export class OllamaClient {
	constructor(private baseUrl: string) {}

	async checkConnection(): Promise<boolean> {
		try {
			const response = await fetch(`${this.baseUrl}/api/tags`, {
				method: "GET",
			});
			return response.ok;
		} catch (error) {
			console.error("Ollama connection check failed:", error);
			return false;
		}
	}

	async listModels(): Promise<string[]> {
		try {
			const response = await fetch(`${this.baseUrl}/api/tags`, {
				method: "GET",
			});

			if (!response.ok) {
				throw new Error(`Failed to fetch models: ${response.status}`);
			}

			const data: OllamaTagsResponse = await response.json();
			return data.models.map((model) => model.name);
		} catch (error) {
			console.error("Failed to list Ollama models:", error);
			throw error;
		}
	}

	async generate(request: OllamaGenerateRequest): Promise<string> {
		try {
			// Disable thinking mode for qwen3 models
			const options = request.options || {};
			if (request.model.toLowerCase().includes("qwen3")) {
				options.enable_thinking = false;
			}

			const response = await fetch(`${this.baseUrl}/api/generate`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					...request,
					stream: false,
					options,
				}),
			});

			if (!response.ok) {
				throw new Error(
					`Ollama API error: ${response.status} ${response.statusText}`,
				);
			}

			const data: OllamaGenerateResponse = await response.json();
			return data.response;
		} catch (error) {
			console.error("Ollama generate failed:", error);
			if (error instanceof Error) {
				throw new Error(`Failed to generate: ${error.message}`);
			}
			throw new Error("Failed to generate response from Ollama");
		}
	}

	async generateStream(
		request: OllamaGenerateRequest,
		onChunk: (chunk: string) => void,
	): Promise<void> {
		try {
			const response = await fetch(`${this.baseUrl}/api/generate`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ ...request, stream: true }),
			});

			if (!response.ok) {
				throw new Error(`Ollama API error: ${response.status}`);
			}

			const reader = response.body?.getReader();
			if (!reader) {
				throw new Error("Response body is not readable");
			}

			const decoder = new TextDecoder();

			while (true) {
				const { done, value } = await reader.read();
				if (done) break;

				const chunk = decoder.decode(value);
				const lines = chunk.split("\n").filter((line) => line.trim());

				for (const line of lines) {
					try {
						const data: OllamaGenerateResponse = JSON.parse(line);
						if (data.response) {
							onChunk(data.response);
						}
						if (data.done) return;
					} catch (e) {
						console.warn("Failed to parse chunk:", line, e);
					}
				}
			}
		} catch (error) {
			console.error("Ollama streaming failed:", error);
			throw error;
		}
	}
}
