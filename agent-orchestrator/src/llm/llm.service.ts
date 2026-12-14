import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { retryWithBackoff } from '../common/retry.util';

@Injectable()
export class LlmService {
  private readonly baseUrl: string;
  private readonly masterKey: string;

  constructor(private readonly config: ConfigService) {
    this.baseUrl = this.config.getOrThrow<string>('LITELLM_BASE_URL');
    this.masterKey = this.config.getOrThrow<string>('LITELLM_MASTER_KEY');
  }

  async chat(prompt: string, model = 'fast-llm') {
    return retryWithBackoff(async () => {
      const res = await fetch(`${this.baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.masterKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (!res.ok) {
        throw new Error(`LiteLLM error ${res.status}: ${await res.text()}`);
      }
      return res.json();
    });
  }
}
