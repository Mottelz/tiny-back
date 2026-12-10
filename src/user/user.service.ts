import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from './entities/user.entity.js';
import { QueryFailedError, Repository } from 'typeorm';
import { hashPassword } from './password.js';
import { Role } from './role.enum.js';
import type { AuthUser } from '../auth/auth.types.js';

const UNIQUE_VIOLATION = '23505';

@Injectable()
export class UserService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  async create(dto: CreateUserDto) {
    const password = await hashPassword(dto.password);
    const user = this.users.create({ ...dto, password: password });
    const saved = await this.withUniqueEmail(() => this.users.save(user));
    return this.findOne(saved.id);
  }

  findAll() {
    return this.users.find();
  }

  findByEmailWithPassword(email: string) {
    return this.users.findOne({
      where: { email },
      select: { id: true, email: true, password: true, role: true }
    });
  }

  async findOne(id: number) {
    const user = await this.users.findOneBy({ id });
    if (!user) throw new NotFoundException();
    return user;
  }

  async update(id: number, dto: UpdateUserDto, user: AuthUser) {
    if (Object.keys(dto).length === 0) throw new BadRequestException('Nothing to update');
    this.assertSelfOrAdmin(id, user);
    const changes = dto.password ? { ...dto, password: await hashPassword(dto.password) } : dto;
    await this.withUniqueEmail(() => this.users.update(id, changes));
    return this.findOne(id);
  }

  async remove(id: number, user: AuthUser) {
    this.assertSelfOrAdmin(id, user);
    const result = await this.users.delete(id);
    if (!result.affected) throw new NotFoundException();
  }

  async updateRole(id: number, role: Role) {
    await this.users.update(id, { role })
    return this.findOne(id);
  }

  // Users may change only their own account; admins may change any.
  private assertSelfOrAdmin(id: number, user: AuthUser) {
    if (id !== user.id && user.role !== Role.Admin) {
      throw new ForbiddenException();
    }
  }

  // `email` is the only unique column, so a unique violation means it is taken.
  private async withUniqueEmail<T>(op: () => Promise<T>) {
    try {
      return await op();
    } catch (err) {
      if (err instanceof QueryFailedError && (err.driverError as { code?: string }).code === UNIQUE_VIOLATION) {
        throw new ConflictException('Email already in use');
      }
      throw err;
    }
  }
}
