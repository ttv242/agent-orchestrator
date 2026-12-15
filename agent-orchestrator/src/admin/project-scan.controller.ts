import { Body, Controller, Get, Headers, Post, Query } from '@nestjs/common';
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

  @Get()
  async scanProject(
    @Headers('x-user-role') roleHeader?: string,
    @Headers('x-user-email') emailHeader?: string,
    @Query('role') roleQuery?: string,
  ) {
    const role = roleHeader || roleQuery || '';
    const email = emailHeader || 'super-admin';
    return this.projectScanService.scanAllLayers(email, role);
  }

  @Post('ai-review')
  async aiReviewProject(
    @Headers('x-user-role') roleHeader?: string,
    @Headers('x-user-email') emailHeader?: string,
    @Query('role') roleQuery?: string,
  ) {
    const role = roleHeader || roleQuery || '';
    const email = emailHeader || 'super-admin';
    return this.projectScanService.runAiDeepReview(email, role);
  }

  @Post('ai-plan')
  async aiPlanProject(
    @Headers('x-user-role') roleHeader?: string,
    @Headers('x-user-email') emailHeader?: string,
    @Query('role') roleQuery?: string,
    @Body() body?: AiPlanRequestBody,
  ) {
    const role = roleHeader || roleQuery || '';
    const email = emailHeader || 'super-admin';
    return this.projectScanService.runAiPlan(email, role, body);
  }
}
