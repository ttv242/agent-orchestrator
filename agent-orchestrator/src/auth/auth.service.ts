import * as crypto from 'node:crypto';
import * as net from 'node:net';
import * as tls from 'node:tls';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { OAuth2Client } from 'google-auth-library';
import { Model } from 'mongoose';
import { RedisService } from '../infra/redis.service';
import { User, UserApprovalStatus, UserDocument } from './user.schema';

interface PendingTicketRecord {
  ticket: string;
  userId: string;
  email: string;
  name: string;
  picture: string;
  status: UserApprovalStatus;
  createdAt: string;
}

const TICKET_TTL_SECONDS = 900;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly oauthClient: OAuth2Client;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly superAdminEmail: string;
  private readonly signingSecret: string;
  private readonly publicBaseUrl: string;

  constructor(
    private readonly config: ConfigService,
    private readonly redis: RedisService,
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
  ) {
    this.clientId = this.config.getOrThrow<string>('GOOGLE_CLIENT_ID');
    this.clientSecret = this.config.getOrThrow<string>('GOOGLE_CLIENT_SECRET');
    this.superAdminEmail = (
      this.config.get<string>('SUPER_ADMIN_EMAIL') || 'tranthanhvinh242@gmail.com'
    )
      .trim()
      .toLowerCase();
    this.signingSecret =
      this.config.get<string>('APPROVAL_SIGNING_SECRET') ||
      crypto.createHash('sha256').update(`${this.clientSecret}:${this.superAdminEmail}`).digest('hex');
    this.publicBaseUrl = (
      this.config.get<string>('PUBLIC_BASE_URL') || 'https://luannt2445.id.vn'
    ).replace(/\/+$/, '');
    this.oauthClient = new OAuth2Client(this.clientId, this.clientSecret);
  }

  private ticketKey(ticket: string): string {
    return `auth:pending_ticket:${ticket}`;
  }

  private signAction(ticket: string, decision: 'approve' | 'reject'): string {
    return crypto
      .createHmac('sha256', this.signingSecret)
      .update(`${ticket}:${decision}`)
      .digest('hex');
  }

  private verifySignature(ticket: string, decision: 'approve' | 'reject', sig: string): boolean {
    const expected = this.signAction(ticket, decision);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(sig || ''), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  async authenticateGoogle(params: { idToken?: string; code?: string; redirectUri?: string }) {
    let resolvedIdToken = params.idToken?.trim();

    if (!resolvedIdToken && params.code?.trim()) {
      const tokenClient = new OAuth2Client(
        this.clientId,
        this.clientSecret,
        params.redirectUri,
      );
      const { tokens } = await tokenClient.getToken(params.code.trim());
      resolvedIdToken = tokens.id_token?.trim();
    }

    if (!resolvedIdToken) {
      throw new UnauthorizedException('Missing Google idToken or authorization code');
    }

    const ticket = await this.oauthClient.verifyIdToken({
      idToken: resolvedIdToken,
      audience: this.clientId,
    });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email) {
      throw new UnauthorizedException('Invalid Google token payload');
    }

    const normalizedEmail = payload.email.trim().toLowerCase();
    const displayName = payload.name || normalizedEmail.split('@')[0];
    const pictureUrl = payload.picture || '';
    const isSuperAdmin = normalizedEmail === this.superAdminEmail;
    const now = new Date();

    const existing = await this.userModel.findOne({
      $or: [{ googleId: payload.sub }, { email: normalizedEmail }],
    });

    if (existing && !isSuperAdmin && existing.status === 'blacklisted') {
      existing.googleId = payload.sub;
      existing.email = normalizedEmail;
      existing.name = displayName;
      existing.picture = pictureUrl;
      existing.lastLoginAt = now;
      await existing.save();

      return {
        status: 'blacklisted' as const,
        user: this.toUserDto(existing),
      };
    }

    const targetStatus: UserApprovalStatus = isSuperAdmin
      ? 'approved'
      : existing?.status === 'approved'
        ? 'approved'
        : 'pending';

    const user = await this.userModel.findOneAndUpdate(
      { googleId: payload.sub },
      {
        $set: {
          email: normalizedEmail,
          name: displayName,
          picture: pictureUrl,
          lastLoginAt: now,
          status: targetStatus,
          role: isSuperAdmin ? 'super_admin' : existing?.role || 'operator',
          ...(isSuperAdmin ? { approvedAt: existing?.approvedAt || now } : {}),
        },
        $setOnInsert: {
          googleId: payload.sub,
          blacklistedAt: null,
          blacklistedReason: '',
        },
      },
      { upsert: true, new: true },
    );

    if (user.status === 'approved') {
      return {
        status: 'approved' as const,
        user: this.toUserDto(user),
      };
    }

    const pendingTicket = crypto.randomBytes(24).toString('hex');
    const record: PendingTicketRecord = {
      ticket: pendingTicket,
      userId: String(user._id),
      email: user.email,
      name: user.name,
      picture: user.picture,
      status: 'pending',
      createdAt: now.toISOString(),
    };

    await this.redis.getClient().set(
      this.ticketKey(pendingTicket),
      JSON.stringify(record),
      'EX',
      TICKET_TTL_SECONDS,
    );

    await this.sendSuperAdminApprovalEmail(record);

    return {
      status: 'pending' as const,
      pendingTicket,
      user: this.toUserDto(user),
    };
  }

  async getPendingTicketStatus(ticket: string) {
    const cleanTicket = String(ticket || '').trim();
    if (!cleanTicket) {
      throw new BadRequestException('Missing ticket');
    }

    const raw = await this.redis.getClient().get(this.ticketKey(cleanTicket));
    if (!raw) {
      return { status: 'expired' as const };
    }

    const record = JSON.parse(raw) as PendingTicketRecord;
    const dbUser = await this.userModel.findById(record.userId);
    if (!dbUser) {
      return { status: 'expired' as const };
    }

    const effectiveStatus = dbUser.status;
    if (effectiveStatus !== record.status) {
      record.status = effectiveStatus;
      await this.redis.getClient().set(
        this.ticketKey(cleanTicket),
        JSON.stringify(record),
        'EX',
        TICKET_TTL_SECONDS,
      );
    }

    if (effectiveStatus === 'approved') {
      return {
        status: 'approved' as const,
        user: this.toUserDto(dbUser),
      };
    }

    if (effectiveStatus === 'blacklisted') {
      return {
        status: 'blacklisted' as const,
        user: this.toUserDto(dbUser),
      };
    }

    return {
      status: 'pending' as const,
      user: this.toUserDto(dbUser),
    };
  }

  async consumeApprovedTicket(ticket: string) {
    const cleanTicket = String(ticket || '').trim();
    if (!cleanTicket) {
      throw new UnauthorizedException('Missing ticket');
    }

    const statusRes = await this.getPendingTicketStatus(cleanTicket);
    if (statusRes.status !== 'approved' || !statusRes.user) {
      throw new ForbiddenException(`Ticket status is ${statusRes.status}`);
    }

    await this.redis.getClient().del(this.ticketKey(cleanTicket));
    return {
      ok: true,
      user: statusRes.user,
    };
  }

  getDecisionLinks(ticket: string) {
    const approveSig = this.signAction(ticket, 'approve');
    const rejectSig = this.signAction(ticket, 'reject');
    const base = `${this.publicBaseUrl}/orchestrator/auth/approval`;
    return {
      reviewApproveUrl: `${base}/confirm?ticket=${encodeURIComponent(ticket)}&decision=approve&sig=${encodeURIComponent(approveSig)}`,
      reviewRejectUrl: `${base}/confirm?ticket=${encodeURIComponent(ticket)}&decision=reject&sig=${encodeURIComponent(rejectSig)}`,
      approveSig,
      rejectSig,
    };
  }

  async applyDecision(params: {
    ticket: string;
    decision: 'approve' | 'reject';
    sig: string;
  }) {
    const ticket = String(params.ticket || '').trim();
    const decision = params.decision;
    const sig = String(params.sig || '').trim();

    if (!ticket || (decision !== 'approve' && decision !== 'reject')) {
      throw new BadRequestException('Invalid ticket or decision');
    }

    if (!this.verifySignature(ticket, decision, sig)) {
      throw new UnauthorizedException('Invalid approval signature');
    }

    const raw = await this.redis.getClient().get(this.ticketKey(ticket));
    if (!raw) {
      throw new BadRequestException('Approval request expired or already processed');
    }

    const record = JSON.parse(raw) as PendingTicketRecord;
    const now = new Date();
    const nextStatus: UserApprovalStatus = decision === 'approve' ? 'approved' : 'blacklisted';

    const updatedUser = await this.userModel.findByIdAndUpdate(
      record.userId,
      {
        $set: {
          status: nextStatus,
          ...(nextStatus === 'approved'
            ? { approvedAt: now, blacklistedAt: null, blacklistedReason: '' }
            : {
                blacklistedAt: now,
                blacklistedReason: 'Rejected by Super Admin during login approval',
              }),
        },
      },
      { new: true },
    );

    if (!updatedUser) {
      throw new BadRequestException('User not found');
    }

    record.status = nextStatus;
    await this.redis.getClient().set(
      this.ticketKey(ticket),
      JSON.stringify(record),
      'EX',
      120,
    );

    return {
      ok: true,
      decision,
      status: nextStatus,
      user: this.toUserDto(updatedUser),
    };
  }

  async listBlacklist() {
    const users = await this.userModel
      .find({ status: 'blacklisted' })
      .sort({ blacklistedAt: -1 })
      .lean();
    return users.map((u) => ({
      id: String(u._id),
      email: u.email,
      name: u.name,
      status: u.status,
      blacklistedAt: u.blacklistedAt,
      blacklistedReason: u.blacklistedReason,
    }));
  }

  async removeFromBlacklist(email: string) {
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized) {
      throw new BadRequestException('Email is required');
    }

    const user = await this.userModel.findOneAndUpdate(
      { email: normalized },
      {
        $set: {
          status: 'pending',
          blacklistedAt: null,
          blacklistedReason: '',
        },
      },
      { new: true },
    );

    if (!user) {
      throw new BadRequestException('User not found');
    }

    return {
      ok: true,
      email: user.email,
      status: user.status,
    };
  }

  private async sendSuperAdminApprovalEmail(record: PendingTicketRecord): Promise<void> {
    const links = this.getDecisionLinks(record.ticket);
    const subject = `[Agent Orchestrator] Yêu cầu phê duyệt đăng nhập: ${record.email}`;
    const htmlBody = `
      <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #111827; max-width: 560px;">
        <h2>Yêu cầu cấp quyền truy cập Dashboard</h2>
        <p>Một tài khoản Google vừa đăng nhập và đang chờ bạn phê duyệt:</p>
        <ul>
          <li><strong>Email:</strong> ${this.escapeHtml(record.email)}</li>
          <li><strong>Tên:</strong> ${this.escapeHtml(record.name)}</li>
          <li><strong>Thời gian:</strong> ${this.escapeHtml(record.createdAt)}</li>
        </ul>
        <p style="margin-top: 20px;">
          <a href="${links.reviewApproveUrl}" style="display:inline-block;padding:10px 18px;background:#16a34a;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;margin-right:10px;">
            Chấp nhận
          </a>
          <a href="${links.reviewRejectUrl}" style="display:inline-block;padding:10px 18px;background:#dc2626;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;">
            Không chấp nhận (Blacklist)
          </a>
        </p>
        <p style="font-size: 12px; color: #6b7280; margin-top: 18px;">
          Nếu chọn <strong>Không chấp nhận</strong>, email này sẽ bị đưa vào blacklist và tự động từ chối ở các lần đăng nhập sau.
        </p>
      </div>
    `;

    const resendApiKey = this.config.get<string>('RESEND_API_KEY')?.trim();
    const mailFrom =
      this.config.get<string>('MAIL_FROM')?.trim() ||
      `Agent Orchestrator <noreply@${new URL(this.publicBaseUrl).hostname}>`;

    if (resendApiKey) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: mailFrom,
          to: [this.superAdminEmail],
          subject,
          html: htmlBody,
        }),
      });
      if (!res.ok) {
        const text = await res.text();
        this.logger.warn(`Resend email failed (${res.status}): ${text}`);
      } else {
        this.logger.log(`Sent approval email to Super Admin ${this.superAdminEmail} for ${record.email}`);
        return;
      }
    }

    const smtpHost = this.config.get<string>('SMTP_HOST')?.trim();
    const smtpUser = this.config.get<string>('SMTP_USER')?.trim();
    const smtpPass = this.config.get<string>('SMTP_PASS')?.trim();
    const smtpPort = Number(this.config.get<string>('SMTP_PORT') || 587);

    if (smtpHost && smtpUser && smtpPass) {
      try {
        await this.sendViaSmtp({
          host: smtpHost,
          port: smtpPort,
          user: smtpUser,
          pass: smtpPass,
          from: mailFrom,
          to: this.superAdminEmail,
          subject,
          html: htmlBody,
        });
        this.logger.log(`Sent SMTP approval email to ${this.superAdminEmail} for ${record.email}`);
        return;
      } catch (err) {
        this.logger.warn(`SMTP send failed: ${(err as Error).message}`);
      }
    }

    this.logger.warn(
      `No email provider (RESEND_API_KEY or SMTP_HOST/USER/PASS) active. Approval links for ${record.email} -> Super Admin ${this.superAdminEmail}: APPROVE=${links.reviewApproveUrl} | REJECT=${links.reviewRejectUrl}`,
    );
  }

  private async sendViaSmtp(params: {
    host: string;
    port: number;
    user: string;
    pass: string;
    from: string;
    to: string;
    subject: string;
    html: string;
  }): Promise<void> {
    const fromEmailMatch = params.from.match(/<([^>]+)>/);
    const envelopeFrom = fromEmailMatch ? fromEmailMatch[1] : params.from;

    await new Promise<void>((resolve, reject) => {
      let socket: net.Socket | tls.TLSSocket = net.connect(params.port, params.host);
      let step = 0;
      let buffer = '';

      const sendCmd = (line: string) => {
        socket.write(`${line}\r\n`);
      };

      const fail = (err: Error) => {
        socket.destroy();
        reject(err);
      };

      socket.setTimeout(10000, () => fail(new Error('SMTP timeout')));
      socket.on('error', fail);

      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line) continue;
          if (/^\d{3}-/.test(line)) continue;
          const code = Number(line.slice(0, 3));
          if (code >= 400) {
            fail(new Error(`SMTP error ${line}`));
            return;
          }

          if (step === 0 && code === 220) {
            step = 1;
            sendCmd('EHLO localhost');
          } else if (step === 1 && code === 250) {
            if (params.port === 587) {
              step = 2;
              sendCmd('STARTTLS');
            } else {
              step = 3;
              sendCmd('AUTH LOGIN');
            }
          } else if (step === 2 && code === 220) {
            step = 3;
            socket.removeAllListeners('data');
            socket.removeAllListeners('error');
            const tlsSocket = tls.connect({
              socket,
              servername: params.host,
            });
            socket = tlsSocket;
            socket.setTimeout(10000, () => fail(new Error('SMTP TLS timeout')));
            socket.on('error', fail);
            socket.on('data', (tlsChunk) => {
              buffer += tlsChunk.toString('utf8');
              const tLines = buffer.split(/\r?\n/);
              buffer = tLines.pop() || '';
              for (const tLine of tLines) {
                if (!tLine || /^\d{3}-/.test(tLine)) continue;
                const tCode = Number(tLine.slice(0, 3));
                if (tCode >= 400) return fail(new Error(`SMTP TLS error ${tLine}`));
                if (step === 3 && tCode === 250) {
                  step = 4;
                  sendCmd('AUTH LOGIN');
                } else if (step === 4 && tCode === 334) {
                  step = 5;
                  sendCmd(Buffer.from(params.user).toString('base64'));
                } else if (step === 5 && tCode === 334) {
                  step = 6;
                  sendCmd(Buffer.from(params.pass).toString('base64'));
                } else if (step === 6 && tCode === 235) {
                  step = 7;
                  sendCmd(`MAIL FROM:<${envelopeFrom}>`);
                } else if (step === 7 && tCode === 250) {
                  step = 8;
                  sendCmd(`RCPT TO:<${params.to}>`);
                } else if (step === 8 && tCode === 250) {
                  step = 9;
                  sendCmd('DATA');
                } else if (step === 9 && tCode === 354) {
                  step = 10;
                  const mime = [
                    `From: ${params.from}`,
                    `To: ${params.to}`,
                    `Subject: =?UTF-8?B?${Buffer.from(params.subject).toString('base64')}?=`,
                    'MIME-Version: 1.0',
                    'Content-Type: text/html; charset=UTF-8',
                    '',
                    params.html,
                    '.',
                  ].join('\r\n');
                  sendCmd(mime);
                } else if (step === 10 && tCode === 250) {
                  step = 11;
                  sendCmd('QUIT');
                } else if (step === 11 && tCode === 221) {
                  socket.end();
                  resolve();
                }
              }
            });
            sendCmd('EHLO localhost');
          } else if (step === 3 && code === 334) {
            step = 5;
            sendCmd(Buffer.from(params.user).toString('base64'));
          } else if (step === 5 && code === 334) {
            step = 6;
            sendCmd(Buffer.from(params.pass).toString('base64'));
          } else if (step === 6 && code === 235) {
            step = 7;
            sendCmd(`MAIL FROM:<${envelopeFrom}>`);
          } else if (step === 7 && code === 250) {
            step = 8;
            sendCmd(`RCPT TO:<${params.to}>`);
          } else if (step === 8 && code === 250) {
            step = 9;
            sendCmd('DATA');
          } else if (step === 9 && code === 354) {
            step = 10;
            const mime = [
              `From: ${params.from}`,
              `To: ${params.to}`,
              `Subject: =?UTF-8?B?${Buffer.from(params.subject).toString('base64')}?=`,
              'MIME-Version: 1.0',
              'Content-Type: text/html; charset=UTF-8',
              '',
              params.html,
              '.',
            ].join('\r\n');
            sendCmd(mime);
          } else if (step === 10 && code === 250) {
            step = 11;
            sendCmd('QUIT');
          } else if (step === 11 && code === 221) {
            socket.end();
            resolve();
          }
        }
      });
    });
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private toUserDto(user: UserDocument) {
    return {
      id: String(user._id),
      googleId: user.googleId,
      email: user.email,
      name: user.name,
      picture: user.picture,
      role: user.role,
      status: user.status,
      lastLoginAt: user.lastLoginAt,
    };
  }
}
