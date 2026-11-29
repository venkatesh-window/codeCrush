import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EmailDeliveryStatus } from '@codecrush/shared';
import type { AppEnv } from '../config/env.validation';

export interface EmailSendRequest {
  to: string;
  subject: string;
  textBody: string;
  htmlBody: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly provider: 'none' | 'console' | 'ses';
  private readonly fromAddress?: string;
  private readonly appPublicUrl: string;
  private readonly sesClient?: SESv2Client;

  constructor(@Inject(ConfigService) config: ConfigService<AppEnv, true>) {
    this.provider = config.get('EMAIL_PROVIDER', { infer: true });
    this.fromAddress = config.get('EMAIL_FROM_ADDRESS', { infer: true });
    this.appPublicUrl = config.get('APP_PUBLIC_URL', { infer: true }).replace(/\/+$/, '');

    if (this.provider === 'ses') {
      const region = config.get('SES_REGION', { infer: true });
      this.sesClient = new SESv2Client({ region });
    }
  }

  getDeliveryCapability(): { configured: boolean; provider: 'none' | 'console' | 'ses' } {
    if (this.provider === 'ses' && this.fromAddress && this.sesClient) {
      return { configured: true, provider: 'ses' };
    }
    if (this.provider === 'console') {
      return { configured: true, provider: 'console' };
    }
    return { configured: false, provider: 'none' };
  }

  async sendVerificationEmail(to: string, token: string): Promise<EmailDeliveryStatus> {
    const verifyUrl = `${this.appPublicUrl}/verify-email?token=${encodeURIComponent(token)}`;
    return this.sendEmail({
      to,
      subject: 'Verify your CodeCrush email address',
      textBody: `Welcome to CodeCrush. Confirm your email address using this single-use link:\n\n${verifyUrl}\n\nIf you did not create this account, you can ignore this message.`,
      htmlBody: `<p>Welcome to CodeCrush.</p><p>Confirm your email address using this single-use link:</p><p><a href="${verifyUrl}">Verify Email Address</a></p><p>If you did not create this account, you can ignore this message.</p>`,
    });
  }

  async sendPasswordResetEmail(to: string, token: string): Promise<EmailDeliveryStatus> {
    const resetUrl = `${this.appPublicUrl}/reset-password?token=${encodeURIComponent(token)}`;
    return this.sendEmail({
      to,
      subject: 'Reset your CodeCrush password',
      textBody: `A password reset was requested for your CodeCrush account.\n\nUse this single-use expiring link to choose a new password:\n${resetUrl}\n\nIf you did not request a reset, you can ignore this message.`,
      htmlBody: `<p>A password reset was requested for your CodeCrush account.</p><p><a href="${resetUrl}">Reset Password</a></p><p>If you did not request a reset, you can ignore this message.</p>`,
    });
  }

  async sendEmailChangeVerification(newEmail: string, token: string): Promise<EmailDeliveryStatus> {
    const confirmUrl = `${this.appPublicUrl}/verify-email?mode=email-change&token=${encodeURIComponent(token)}`;
    return this.sendEmail({
      to: newEmail,
      subject: 'Confirm your new CodeCrush email address',
      textBody: `Confirm switching your CodeCrush account email to this address:\n\n${confirmUrl}\n\nIf you did not request this change, secure your account and sign out all sessions immediately.`,
      htmlBody: `<p>Confirm switching your CodeCrush account email to this address:</p><p><a href="${confirmUrl}">Confirm Email Change</a></p><p>If you did not request this change, secure your account immediately.</p>`,
    });
  }

  async sendEmail(request: EmailSendRequest): Promise<EmailDeliveryStatus> {
    if (this.provider === 'none') {
      return {
        configured: false,
        sent: false,
        provider: 'none',
        note: 'Transactional email provider is not configured (EMAIL_PROVIDER=none).',
      };
    }

    if (this.provider === 'console') {
      this.logger.log(
        JSON.stringify({
          event: 'email_console_preview',
          toDomain: request.to.split('@')[1] ?? 'unknown',
          subject: request.subject,
        }),
      );
      return {
        configured: true,
        sent: true,
        provider: 'console',
        note: 'Logged non-production email preview without external delivery.',
      };
    }

    if (!this.sesClient || !this.fromAddress) {
      return {
        configured: false,
        sent: false,
        provider: 'ses',
        note: 'Amazon SES client or EMAIL_FROM_ADDRESS is incomplete.',
      };
    }

    try {
      await this.sesClient.send(
        new SendEmailCommand({
          FromEmailAddress: this.fromAddress,
          Destination: { ToAddresses: [request.to] },
          Content: {
            Simple: {
              Subject: { Data: request.subject, Charset: 'UTF-8' },
              Body: {
                Text: { Data: request.textBody, Charset: 'UTF-8' },
                Html: { Data: request.htmlBody, Charset: 'UTF-8' },
              },
            },
          },
        }),
      );
      return { configured: true, sent: true, provider: 'ses' };
    } catch (error) {
      this.logger.error(
        JSON.stringify({
          event: 'email_ses_delivery_failed',
          error: error instanceof Error ? error.message : 'SES error',
        }),
      );
      return {
        configured: true,
        sent: false,
        provider: 'ses',
        note: 'Amazon SES delivery attempt failed.',
      };
    }
  }
}
