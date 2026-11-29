import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import {
  DeleteAccountSchema,
  UpdateProfileSchema,
  type DeleteAccountInput,
  type UpdateProfileInput,
  type UserDataExportBundle,
  type UserProfile,
} from '@codecrush/shared';
import type { AuthenticatedRequestUser } from '../auth/auth.types';
import { REFRESH_COOKIE_NAME, REFRESH_COOKIE_PATH } from '../auth/auth.controller';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import type { AppEnv } from '../config/env.validation';
import { UsersService } from './users.service';

@Controller({
  path: 'users',
  version: '1',
})
export class UsersController {
  constructor(
    @Inject(UsersService) private readonly usersService: UsersService,
    @Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>,
  ) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMe(@CurrentUser() user: AuthenticatedRequestUser): Promise<UserProfile> {
    return this.usersService.getOwnProfile(user.id);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  updateMe(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(UpdateProfileSchema)) body: UpdateProfileInput,
  ): Promise<UserProfile> {
    return this.usersService.updateOwnProfile(user.id, body);
  }

  @Post('me/avatar')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 2 * 1024 * 1024,
      },
    }),
  )
  uploadAvatar(
    @CurrentUser() user: AuthenticatedRequestUser,
    @UploadedFile() file: { buffer: Buffer; mimetype: string; size: number } | undefined,
  ): Promise<UserProfile> {
    return this.usersService.uploadAvatar(user.id, file);
  }

  @Delete('me/avatar')
  @UseGuards(JwtAuthGuard)
  removeAvatar(@CurrentUser() user: AuthenticatedRequestUser): Promise<UserProfile> {
    return this.usersService.removeUploadedAvatar(user.id);
  }

  @Get('me/export')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  exportMyData(@CurrentUser() user: AuthenticatedRequestUser): Promise<UserDataExportBundle> {
    return this.usersService.exportMyData(user.id);
  }

  @Post('me/delete')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @Throttle({ auth: { limit: 5, ttl: 60000 } })
  async deleteMyAccount(
    @CurrentUser() user: AuthenticatedRequestUser,
    @Body(new ZodValidationPipe(DeleteAccountSchema)) body: DeleteAccountInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ deleted: boolean }> {
    const result = await this.usersService.deleteMyAccount(user.id, body);
    const isProduction = this.config.get('NODE_ENV', { infer: true }) === 'production';
    const domain = this.config.get('COOKIE_DOMAIN', { infer: true });
    const sameSite = this.config.get('COOKIE_SAME_SITE', { infer: true });

    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: isProduction || sameSite === 'none',
      sameSite,
      path: REFRESH_COOKIE_PATH,
      ...(domain ? { domain } : {}),
    });

    return result;
  }

  @Get('avatars/:filename')
  async serveAvatar(@Param('filename') filename: string, @Res() res: Response): Promise<void> {
    const loaded = await this.usersService.loadAvatarFile(filename);
    res.setHeader('Content-Type', loaded.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader('Cache-Control', loaded.cacheControl);
    res.send(loaded.buffer);
  }
}
