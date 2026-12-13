import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException, createParamDecorator } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';

type AuthorizedRequest = Request & { address: string };

@Injectable()
export class TokenGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthorizedRequest>();
    const address = this.auth.addressFor(request.headers.authorization);
    if (!address) throw new UnauthorizedException();
    request.address = address;
    return true;
  }
}

/** The address of the token owner; only on routes behind TokenGuard. */
export const Address = createParamDecorator(
  (_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<AuthorizedRequest>().address,
);
