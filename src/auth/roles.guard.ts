import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Role } from "../user/role.enum.js";
import { ROLES_KEY } from "./roles.decorator.js";
import { AuthRequest } from "./auth.types.js";

@Injectable()
export class RolesGuard implements CanActivate {
    constructor(private readonly reflector: Reflector) {}

    canActivate(context: ExecutionContext): boolean {
        const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);

        if(!roles) return true;

        const { user } = context.switchToHttp().getRequest<AuthRequest>();
        return roles.includes(user.role);
    }
}