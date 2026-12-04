import type { Request } from 'express';
import { Role } from '../user/role.enum.js';

export type JwtPayload = { sub: number, email: string, role: Role }

export type AuthUser = { id: number, email: string, role: Role }

export type AuthRequest = Request & { user: AuthUser }