import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { TokenGuard } from './token.guard';

@Module({
  providers: [AuthService, TokenGuard],
  exports: [AuthService, TokenGuard],
})
export class AuthModule {}
