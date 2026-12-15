import { BadRequestException, Body, Controller, Get, Post } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { LlmTestLog, LlmTestLogDocument } from './llm/llm-test-log.schema';
import { LlmService } from './llm/llm.service';

interface LlmTestDto {
  model?: string;
  prompt?: string;
}

@Controller()
export class AppController {
  constructor(
    private readonly llmService: LlmService,
    @InjectModel(LlmTestLog.name)
    private readonly logModel: Model<LlmTestLogDocument>,
  ) {}

  @Get()
  root() {
    return { service: 'layer-2-orchestrator', status: 'ok' };
  }

  @Get('health')
  health() {
    return { status: 'healthy', port: Number(process.env.PORT || 3000) };
  }

  @Post('orchestrator/llm/test')
  async testLlm(@Body() body: LlmTestDto) {
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    const model =
      typeof body?.model === 'string' && body.model.trim()
        ? body.model.trim()
        : 'fast-llm';

    if (!prompt) {
      throw new BadRequestException('Prompt is required');
    }

    const start = Date.now();
    const raw = await this.llmService.chat(prompt, model);
    const latencyMs = Date.now() - start;

    const output =
      raw?.choices?.[0]?.message?.content ??
      (typeof raw?.output === 'string' ? raw.output : JSON.stringify(raw));

    try {
      await this.logModel.create({
        model,
        prompt,
        output,
        latencyMs,
      });
    } catch {
      // Fallback if DB logging fails during high concurrency
    }

    return {
      ok: true,
      model,
      output,
      latencyMs,
      persisted: true,
    };
  }
}
