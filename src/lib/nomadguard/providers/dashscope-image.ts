import { ProviderError } from "../video-provider.ts";
import { DASHSCOPE_IMAGE_MODEL } from "../models.ts";

export type DashScopeImageOptions = {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  timeoutMs?: number;
};

const IMAGE_SIZE: Record<string, string> = {
  "9:16": "1536*2688",
  "16:9": "2688*1536",
  "1:1": "2048*2048",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export class DashScopeImageProvider {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: NonNullable<DashScopeImageOptions["fetchImpl"]>;
  private readonly timeoutMs: number;

  constructor(options: DashScopeImageOptions) {
    this.apiKey = options.apiKey.trim();
    this.baseUrl = (options.baseUrl?.trim() || "https://dashscope-intl.aliyuncs.com/api/v1").replace(/\/$/, "");
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 90000;
  }

  async generate(prompt: string, aspectRatio: string): Promise<{ model: string; url: string }> {
    if (!this.apiKey) {
      throw new ProviderError("dashscope", "Add a DashScope / QwenCloud API key in Settings to generate images.", {
        status: 401,
        code: "not_configured",
      });
    }

    const response = await this.fetchImpl(
      `${this.baseUrl}/services/aigc/multimodal-generation/generation`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: DASHSCOPE_IMAGE_MODEL,
          input: {
            messages: [{ role: "user", content: [{ text: prompt }] }],
          },
          parameters: {
            size: IMAGE_SIZE[aspectRatio] ?? IMAGE_SIZE["9:16"],
            n: 1,
            prompt_extend: true,
            watermark: false,
          },
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      },
    ).catch((error: unknown) => {
      throw new ProviderError(
        "dashscope",
        error instanceof Error ? error.message : "Network error contacting DashScope image generation.",
        { code: "network_error", retryable: true },
      );
    });

    const responseText = await response.text();
    let payload: unknown;
    try {
      payload = responseText ? JSON.parse(responseText) : {};
    } catch {
      payload = {};
    }
    if (!response.ok) {
      const body = isRecord(payload) ? payload : {};
      const providerMessage = typeof body.message === "string" ? body.message : "";
      const providerCode = typeof body.code === "string" ? body.code : "request_failed";
      throw new ProviderError(
        "dashscope",
        providerMessage || `DashScope image generation returned ${response.status}.`,
        { status: response.status, code: providerCode },
      );
    }

    const output = isRecord(payload) && isRecord(payload.output) ? payload.output : {};
    const choices = Array.isArray(output.choices) ? output.choices : [];
    const choice = choices[0];
    const message = isRecord(choice) && isRecord(choice.message) ? choice.message : {};
    const content = Array.isArray(message.content) ? message.content : [];
    const image = content.find((part) => isRecord(part) && typeof part.image === "string");
    const url = isRecord(image) ? image.image : undefined;
    if (typeof url !== "string" || !url.startsWith("https://")) {
      throw new ProviderError("dashscope", "DashScope returned no valid image URL.", {
        status: 502,
        code: "missing_image_url",
      });
    }

    return { model: DASHSCOPE_IMAGE_MODEL, url };
  }
}
