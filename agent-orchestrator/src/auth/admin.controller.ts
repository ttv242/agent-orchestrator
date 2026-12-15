import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { UserApprovalStatus } from './user.schema';

interface CreateUserBody {
  email?: string;
  name?: string;
  role?: string;
  status?: UserApprovalStatus;
  blacklistedReason?: string;
}

interface UpdateUserBody {
  name?: string;
  role?: string;
  status?: UserApprovalStatus;
  blacklistedReason?: string;
}

interface AddBlacklistBody {
  email?: string;
  name?: string;
  reason?: string;
}

@Controller('orchestrator/admin')
export class AdminController {
  constructor(private readonly authService: AuthService) {}

  private async assertSuperAdmin(actorEmail?: string) {
    const allowed = await this.authService.verifySuperAdminActor(actorEmail);
    if (!allowed) {
      throw new ForbiddenException('Super Admin access required');
    }
  }

  @Get('users')
  async listUsers(
    @Headers('x-actor-email') actorEmail?: string,
    @Query('q') q?: string,
    @Query('status') status?: string,
  ) {
    await this.assertSuperAdmin(actorEmail);
    return {
      ok: true,
      items: await this.authService.listUsers({ q, status }),
    };
  }

  @Post('users')
  async createUser(
    @Headers('x-actor-email') actorEmail: string | undefined,
    @Body() body: CreateUserBody,
  ) {
    await this.assertSuperAdmin(actorEmail);
    if (!body?.email?.trim()) {
      throw new BadRequestException('Email is required');
    }
    return {
      ok: true,
      user: await this.authService.adminCreateUser(body),
    };
  }

  @Patch('users/:id')
  async updateUser(
    @Headers('x-actor-email') actorEmail: string | undefined,
    @Param('id') id: string,
    @Body() body: UpdateUserBody,
  ) {
    await this.assertSuperAdmin(actorEmail);
    return {
      ok: true,
      user: await this.authService.adminUpdateUser(id, body),
    };
  }

  @Delete('users/:id')
  async deleteUser(
    @Headers('x-actor-email') actorEmail: string | undefined,
    @Param('id') id: string,
  ) {
    await this.assertSuperAdmin(actorEmail);
    return this.authService.adminDeleteUser(id);
  }

  @Get('blacklist')
  async listBlacklist(@Headers('x-actor-email') actorEmail?: string) {
    await this.assertSuperAdmin(actorEmail);
    return {
      ok: true,
      items: await this.authService.listBlacklist(),
    };
  }

  @Post('blacklist')
  async addBlacklist(
    @Headers('x-actor-email') actorEmail: string | undefined,
    @Body() body: AddBlacklistBody,
  ) {
    await this.assertSuperAdmin(actorEmail);
    return {
      ok: true,
      item: await this.authService.addToBlacklist(body),
    };
  }

  @Patch('blacklist')
  async updateBlacklistReason(
    @Headers('x-actor-email') actorEmail: string | undefined,
    @Body() body: AddBlacklistBody,
  ) {
    await this.assertSuperAdmin(actorEmail);
    return {
      ok: true,
      item: await this.authService.updateBlacklistReason(body?.email || '', body?.reason || ''),
    };
  }

  @Delete('blacklist')
  async removeBlacklist(
    @Headers('x-actor-email') actorEmail: string | undefined,
    @Query('email') email: string,
  ) {
    await this.assertSuperAdmin(actorEmail);
    return this.authService.removeFromBlacklist(email);
  }
}
