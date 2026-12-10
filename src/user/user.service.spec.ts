import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { UserService } from './user.service.js';
import { User } from './entities/user.entity.js';
import {
  MockRepository,
  mockRepositoryProvider,
} from '../test/mock-repository.js';
import { verifyPassword } from './password.js';
import { Role } from './role.enum.js';

const queryError = (code: string) =>
  new QueryFailedError('query', [], Object.assign(new Error(code), { code }));

// The logged-in user. Tests act on user 1, so this is "yourself".
const ann = { id: 1, email: 'ann@example.com', role: Role.User };

describe('UserService', () => {
  let service: UserService;
  let repo: MockRepository<User>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [UserService, mockRepositoryProvider(User)],
    }).compile();

    service = module.get<UserService>(UserService);
    repo = module.get<MockRepository<User>>(getRepositoryToken(User));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('hashes the password and returns the user without it', async () => {
      const dto = { name: 'Ann', email: 'ann@example.com', password: 'secret123' };
      const user = { id: 1, name: dto.name, email: dto.email } as User;
      repo.create!.mockImplementation((data) => data);
      repo.save!.mockResolvedValue(user);
      repo.findOneBy!.mockResolvedValue(user)

      await expect(service.create(dto)).resolves.toBe(user);
      expect(repo.findOneBy).toHaveBeenCalledWith({ id: 1 })

      const created = repo.create!.mock.calls[0][0];
      expect(created.password).not.toBe(dto.password);
      expect(await verifyPassword(created.password, dto.password)).toBe(true);
    });

    it('throws ConflictException when the email is taken', async () => {
      const dto = { name: 'Ann', email: 'ann@example.com', password: 'secret123' };
      repo.create!.mockImplementation((data) => data);
      repo.save!.mockRejectedValue(queryError('23505'));

      await expect(service.create(dto)).rejects.toThrow(
        new ConflictException('Email already in use'),
      );
    });
  });

  describe('findAll', () => {
    it('returns all users', async () => {
      const users = [{ id: 1 }, { id: 2 }] as User[];
      repo.find!.mockResolvedValue(users);

      await expect(service.findAll()).resolves.toBe(users);
    });
  });

  describe('findOne', () => {
    it('returns the user when found', async () => {
      const user = { id: 1 } as User;
      repo.findOneBy!.mockResolvedValue(user);

      await expect(service.findOne(1)).resolves.toBe(user);
      expect(repo.findOneBy).toHaveBeenCalledWith({ id: 1 });
    });

    it('throws NotFoundException when missing', async () => {
      repo.findOneBy!.mockResolvedValue(null);

      await expect(service.findOne(1)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('update', () => {
    it('updates then returns the fresh user', async () => {
      const user = { id: 1, name: 'New' } as User;
      repo.update!.mockResolvedValue({ affected: 1 });
      repo.findOneBy!.mockResolvedValue(user);

      await expect(service.update(1, { name: 'New' }, ann)).resolves.toBe(user);
      expect(repo.update).toHaveBeenCalledWith(1, { name: 'New' });
    });

    it('throws ConflictException when the new email is taken', async () => {
      repo.update!.mockRejectedValue(queryError('23505'));

      await expect(
        service.update(1, { email: 'taken@example.com' }, ann),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repo.findOneBy).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when the user does not exist', async () => {
      repo.update!.mockResolvedValue({ affected: 0 });
      repo.findOneBy!.mockResolvedValue(null);

      await expect(service.update(1, { name: 'New' }, ann)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('update and remove, on someone else', () => {
    it('throws ForbiddenException for another user', async () => {
      await expect(service.update(2, { name: 'New' }, ann)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.remove(2, ann)).rejects.toBeInstanceOf(ForbiddenException);
      expect(repo.update).not.toHaveBeenCalled();
      expect(repo.delete).not.toHaveBeenCalled();
    });

    it('lets an admin through', async () => {
      const admin = { ...ann, role: Role.Admin };
      repo.delete!.mockResolvedValue({ affected: 1, raw: [] });

      await expect(service.remove(2, admin)).resolves.toBeUndefined();
    });
  });

  describe('updateRole', () => {
    it('updates the role then returns the fresh user', async () => {
      const user = { id: 1, role: Role.Admin } as User;
      repo.findOneBy!.mockResolvedValue(user);

      await expect(service.updateRole(1, Role.Admin)).resolves.toBe(user);
      expect(repo.update).toHaveBeenCalledWith(1, { role: Role.Admin });
    });

    it('throws NotFoundException when the user does not exist', async () => {
      repo.findOneBy!.mockResolvedValue(null);

      await expect(service.updateRole(1, Role.Admin)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('remove', () => {
    it('deletes by id', async () => {
      repo.delete!.mockResolvedValue({ affected: 1, raw: [] });

      await expect(service.remove(1, ann)).resolves.toBeUndefined();
      expect(repo.delete).toHaveBeenCalledWith(1);
    });

    it('throws NotFoundException when nothing was deleted', async () => {
      repo.delete!.mockResolvedValue({ affected: 0, raw: [] });

      await expect(service.remove(1, ann)).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
