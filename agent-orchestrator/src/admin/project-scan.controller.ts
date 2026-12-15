import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Post,
} from '@nestjs/common';
import { ProjectScanService } from './project-scan.service';

interface AiPlanRequestBody {
  goal?: string;
  focusFiles?: string[];
  autoPush?: boolean;
  autoDeploy?: boolean;
}

@Controller('admin/project-scan')
export class ProjectScanController {
  constructor(private readonly projectScanService: ProjectScanService) {}

  private resolveActor(roleHeader?: string, emailHeader?: string, internalTokenHeader?: string) {
    const expectedToken = (process.env.ORCHESTRATOR_INTERNAL_TOKEN || '').trim();
    if (expectedToken && internalTokenHeader && internalTokenHeader.trim() !== expectedToken) {
      throw new ForbiddenException('Mã xác thực nội bộ (Internal Token) không hợp lệ hoặc đã hết hạn.');
    }

    const role = (roleHeader || '').trim().toUpperCase();
    const email = (emailHeader || '').trim();
    return { role, email };
  }

  @Get()
  async scanProject(
    @Headers('x-user-role') roleHeader?: string,
    @Headers('x-user-email') emailHeader?: string,
    @Headers('x-internal-token') internalTokenHeader?: string,
  ) {
    const { role, email } = this.resolveActor(roleHeader, emailHeader, internalTokenHeader);
    return this.projectScanService.scanAllLayers(email, role);
  }

  @Post('ai-review')
  async aiReviewProject(
    @Headers('x-user-role') roleHeader?: string,
    @Headers('x-user-email') emailHeader?: string,
    @Headers('x-internal-token') internalTokenHeader?: string,
  ) {
    const { role, email } = this.resolveActor(roleHeader, emailHeader, internalTokenHeader);
    return this.projectScanService.runAiDeepReview(email, role);
  }

  @Post('ai-plan')
  async aiPlanProject(
    @Headers('x-user-role') roleHeader?: string,
    @Headers('x-user-email') emailHeader?: string,
    @Headers('x-internal-token') internalTokenHeader?: string,
    @Body() body?: AiPlanRequestBody,
  ) {
    const { role, email } = this.resolveActor(roleHeader, emailHeader, internalTokenHeader);
    return this.projectScanService.runAiPlan(email, role, body);
  }
}
