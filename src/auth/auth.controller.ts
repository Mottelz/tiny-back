import { Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthService } from './auth.service.js';
import type { AuthUser } from './auth.types.js';
import { Public } from './public.decorator.js'; 
import { CurrentUser } from './current-user.decorator.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @UseGuards(AuthGuard('local')) 
  @Post('login')
  @HttpCode(200)
  login(@CurrentUser() user: AuthUser) {
    return this.authService.login(user);
  }

  @Get('profile')
  profile(@CurrentUser() user: AuthUser) {
    return this.authService.profile(user);
  }
}
