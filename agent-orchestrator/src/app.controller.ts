import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get()
  root() {
    return { service: 'layer-2-orchestrator', status: 'ok' };
  }

  @Get('health')
  health() {
    return { status: 'healthy', port: Number(process.env.PORT || 3000) };
  }
}
