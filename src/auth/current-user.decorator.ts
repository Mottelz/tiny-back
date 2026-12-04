import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { AuthRequest, AuthUser } from './auth.types.js';

export const CurrentUser = createParamDecorator(
    (_data: unknown, context: ExecutionContext): AuthUser => context.switchToHttp().getRequest<AuthRequest>().user
)