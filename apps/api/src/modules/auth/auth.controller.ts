import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  SkipCsrf,
} from '../../common/decorators/auth.decorators';
import {
  AdminLoginDto,
  ForgotPasswordDto,
  GoogleAuthDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  SendOtpDto,
  VerifyAdminMfaDto,
  VerifyOtpDto,
} from './auth.dto';
import { AuthService } from './auth.service';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private extractMeta(req: Request) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };
  }

  private setAuthCookies(
    res: Response,
    tokens: { accessToken: string; refreshToken: string; csrfToken: string },
  ) {
    const isProd = process.env.NODE_ENV === 'production';
    res.cookie('qsh_access_token', tokens.accessToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      maxAge: 15 * 60 * 1000,
      path: '/',
    });
    res.cookie('qsh_refresh_token', tokens.refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });
    res.cookie('qsh_csrf_token', tokens.csrfToken, {
      httpOnly: false,
      secure: isProd,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });
  }

  private clearAuthCookies(res: Response) {
    res.clearCookie('qsh_access_token', { path: '/' });
    res.clearCookie('qsh_refresh_token', { path: '/' });
    res.clearCookie('qsh_csrf_token', { path: '/' });
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.registerCustomer(dto, this.extractMeta(req));
    this.setAuthCookies(res, result.tokens);
    const isMobile = req.headers['x-client-type'] === 'mobile';
    return {
      user: result.user,
      otpDelivery: result.otpDelivery,
      csrfToken: result.tokens.csrfToken,
      ...(isMobile ? { tokens: result.tokens } : {}),
    };
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.loginCustomer(dto, this.extractMeta(req));
    this.setAuthCookies(res, result.tokens);
    const isMobile = req.headers['x-client-type'] === 'mobile';
    return {
      user: result.user,
      csrfToken: result.tokens.csrfToken,
      ...(isMobile ? { tokens: result.tokens } : {}),
    };
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('otp/send')
  sendOtp(@Body() dto: SendOtpDto) {
    return this.authService.sendOtp(dto);
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Post('otp/verify')
  async verifyOtp(
    @Body() dto: VerifyOtpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.verifyOtp(dto, this.extractMeta(req));
    if ('tokens' in result && result.tokens && 'user' in result && result.user) {
      this.setAuthCookies(res, result.tokens);
      const isMobile = req.headers['x-client-type'] === 'mobile';
      return {
        verified: result.verified,
        user: result.user,
        csrfToken: result.tokens.csrfToken,
        ...(isMobile ? { tokens: result.tokens } : {}),
      };
    }

    return result;
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Post('google')
  async googleLogin(
    @Body() dto: GoogleAuthDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.googleLogin(dto, this.extractMeta(req));
    this.setAuthCookies(res, result.tokens);
    return { user: result.user, csrfToken: result.tokens.csrfToken };
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('admin/login')
  async adminLogin(
    @Body() dto: AdminLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.adminLogin(dto, this.extractMeta(req));
    if (!result.mfaRequired && 'tokens' in result && result.tokens) {
      this.setAuthCookies(res, result.tokens);
      return {
        mfaRequired: false,
        user: result.user,
        csrfToken: result.tokens.csrfToken,
      };
    }
    return result;
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Post('admin/mfa/verify')
  async verifyAdminMfa(
    @Body() dto: VerifyAdminMfaDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.verifyAdminMfa(dto, this.extractMeta(req));
    this.setAuthCookies(res, result.tokens);
    return { user: result.user, csrfToken: result.tokens.csrfToken };
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = dto.refreshToken || req.cookies?.qsh_refresh_token;
    const result = await this.authService.refreshSession(token, this.extractMeta(req));
    this.setAuthCookies(res, result.tokens);
    const isMobile = req.headers['x-client-type'] === 'mobile';
    return {
      user: result.user,
      csrfToken: result.tokens.csrfToken,
      ...(isMobile ? { tokens: result.tokens } : {}),
    };
  }

  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.clearAuthCookies(res);
    return this.authService.logout(user.sessionId);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }

  @ApiBearerAuth()
  @Get('sessions')
  sessions(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.listActiveSessions(user.userId);
  }

  @ApiBearerAuth()
  @Delete('sessions/:id')
  revokeSession(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.authService.revokeSession(user.userId, id);
  }
}
