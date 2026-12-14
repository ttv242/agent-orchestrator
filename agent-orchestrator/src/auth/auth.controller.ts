import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Post,
  Query,
} from '@nestjs/common';
import { AuthService } from './auth.service';

interface GoogleAuthDto {
  idToken?: string;
  code?: string;
  redirectUri?: string;
}

interface ConsumeTicketDto {
  ticket?: string;
}

interface DecisionDto {
  ticket?: string;
  decision?: 'approve' | 'reject';
  sig?: string;
}

@Controller('orchestrator/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('google')
  async loginWithGoogle(@Body() body: GoogleAuthDto) {
    if (!body?.idToken?.trim() && !body?.code?.trim()) {
      throw new BadRequestException('idToken or code is required');
    }

    const result = await this.authService.authenticateGoogle({
      idToken: body.idToken,
      code: body.code,
      redirectUri: body.redirectUri,
    });

    return {
      ok: true,
      ...result,
    };
  }

  @Get('approval/status')
  async getApprovalStatus(@Query('ticket') ticket: string) {
    return this.authService.getPendingTicketStatus(ticket);
  }

  @Post('approval/consume')
  async consumeApproval(@Body() body: ConsumeTicketDto) {
    return this.authService.consumeApprovedTicket(body?.ticket || '');
  }

  @Get('approval/confirm')
  @Header('Content-Type', 'text/html; charset=utf-8')
  async renderConfirmationPage(
    @Query('ticket') ticket: string,
    @Query('decision') decision: string,
    @Query('sig') sig: string,
  ) {
    const safeTicket = this.esc(ticket || '');
    const safeDecision = decision === 'reject' ? 'reject' : 'approve';
    const safeSig = this.esc(sig || '');
    const actionLabel =
      safeDecision === 'approve' ? 'Chấp nhận cấp quyền' : 'Không chấp nhận & đưa vào Blacklist';
    const btnColor = safeDecision === 'approve' ? '#16a34a' : '#dc2626';

    return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Xác nhận phê duyệt đăng nhập</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0b1020; color: #f8fafc; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; }
    .card { background: #111827; border: 1px solid #1f2937; border-radius: 12px; padding: 28px; max-width: 440px; width: 100%; }
    button { width: 100%; padding: 12px 16px; border: 0; border-radius: 8px; color: #fff; font-weight: 600; font-size: 15px; cursor: pointer; background: ${btnColor}; }
  </style>
</head>
<body>
  <div class="card">
    <h2 style="margin-top:0">Xác nhận quyết định của Super Admin</h2>
    <p style="color:#94a3b8;font-size:14px">Bấm nút bên dưới để áp dụng quyết định cho yêu cầu đăng nhập này.</p>
    <form method="POST" action="/orchestrator/auth/approval/decide">
      <input type="hidden" name="ticket" value="${safeTicket}" />
      <input type="hidden" name="decision" value="${safeDecision}" />
      <input type="hidden" name="sig" value="${safeSig}" />
      <button type="submit">${actionLabel}</button>
    </form>
  </div>
</body>
</html>`;
  }

  @Post('approval/decide')
  @Header('Content-Type', 'text/html; charset=utf-8')
  async decideApproval(@Body() body: DecisionDto) {
    try {
      const result = await this.authService.applyDecision({
        ticket: body?.ticket || '',
        decision: body?.decision === 'reject' ? 'reject' : 'approve',
        sig: body?.sig || '',
      });

      const statusText =
        result.status === 'approved'
          ? `Đã <strong>CHẤP NHẬN</strong> tài khoản <strong>${this.esc(result.user.email)}</strong>. Màn hình của người dùng sẽ tự động vào Dashboard.`
          : `Đã <strong>TỪ CHỐI &amp; ĐƯA VÀO BLACKLIST</strong> tài khoản <strong>${this.esc(result.user.email)}</strong>. Người dùng sẽ bị văng và chặn ở các lần đăng nhập sau.`;

      return `<!doctype html>
<html lang="vi">
<head><meta charset="utf-8" /><title>Đã xử lý</title>
<style>body{font-family:system-ui,sans-serif;background:#0b1020;color:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}.card{background:#111827;border:1px solid #1f2937;border-radius:12px;padding:28px;max-width:460px}</style>
</head>
<body><div class="card"><h2 style="margin-top:0">Hoàn tất</h2><p>${statusText}</p></div></body></html>`;
    } catch (err) {
      return `<!doctype html>
<html lang="vi">
<head><meta charset="utf-8" /><title>Lỗi</title>
<style>body{font-family:system-ui,sans-serif;background:#0b1020;color:#fecaca;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}.card{background:#111827;border:1px solid #7f1d1d;border-radius:12px;padding:28px;max-width:460px}</style>
</head>
<body><div class="card"><h2 style="margin-top:0">Không thể xử lý</h2><p>${this.esc((err as Error).message)}</p></div></body></html>`;
    }
  }

  @Get('blacklist')
  async getBlacklist() {
    return { ok: true, items: await this.authService.listBlacklist() };
  }

  @Delete('blacklist')
  async removeBlacklist(@Query('email') email: string) {
    return this.authService.removeFromBlacklist(email);
  }

  private esc(input: string): string {
    return input
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
