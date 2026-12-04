import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { PostService } from './post.service.js';
import { Post } from './entities/post.entity.js';
import type { AuthUser } from '../auth/auth.types.js';
import { Role } from '../user/role.enum.js';
import {
  MockRepository,
  mockRepositoryProvider,
} from '../test/mock-repository.js';

const queryError = (code: string) =>
  new QueryFailedError('query', [], Object.assign(new Error(code), { code }));

const owner: AuthUser = { id: 7, email: 'ann@example.com', role: Role.User };
const stranger: AuthUser = { id: 8, email: 'bob@example.com', role: Role.User };
const admin: AuthUser = { id: 9, email: 'root@example.com', role: Role.Admin };

describe('PostService', () => {
  let service: PostService;
  let repo: MockRepository<Post>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PostService, mockRepositoryProvider(Post)],
    }).compile();

    service = module.get<PostService>(PostService);
    repo = module.get<MockRepository<Post>>(getRepositoryToken(Post));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    const dto = { title: 'Hi', content: 'Hello' };

    it('saves the post for the given author, then returns it with its author', async () => {
      const post = { id: 1, ...dto, authorId: 7 } as Post;
      const withAuthor = { id: 1, ...dto, authorId: 7, author: { id: 7, name: 'Ann' } } as Post;
      repo.create!.mockReturnValue(post);
      repo.save!.mockResolvedValue(post);
      repo.findOne!.mockResolvedValue(withAuthor);

      await expect(service.create(dto, 7)).resolves.toBe(withAuthor);
      expect(repo.create).toHaveBeenCalledWith({ ...dto, authorId: 7 });
      expect(repo.save).toHaveBeenCalledWith(post);
    });

    it('throws BadRequestException when the author does not exist', async () => {
      repo.save!.mockRejectedValue(queryError('23503'));

      await expect(service.create(dto, 7)).rejects.toThrow(
        new BadRequestException('User 7 does not exist'),
      );
    });

    it('rethrows other query errors', async () => {
      const err = queryError('23505');
      repo.save!.mockRejectedValue(err);

      await expect(service.create(dto, 7)).rejects.toBe(err);
    });
  });

  describe('findAll', () => {
    it('returns all posts with their authors, newest first', async () => {
      const posts = [{ id: 2 }, { id: 1 }] as Post[];
      repo.find!.mockResolvedValue(posts);

      await expect(service.findAll()).resolves.toBe(posts);
      expect(repo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          relations: { author: true },
          order: { id: 'DESC' },
        }),
      );
    });
  });

  describe('findOne', () => {
    it('returns the post when found', async () => {
      const post = { id: 1 } as Post;
      repo.findOne!.mockResolvedValue(post);

      await expect(service.findOne(1)).resolves.toBe(post);
      expect(repo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 1 } }),
      );
    });

    it('throws NotFoundException when missing', async () => {
      repo.findOne!.mockResolvedValue(null);

      await expect(service.findOne(1)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('update', () => {
    const post = { id: 1, title: 'New', authorId: owner.id } as Post;

    it('updates then returns the fresh post', async () => {
      repo.findOne!.mockResolvedValue(post);
      repo.update!.mockResolvedValue({ affected: 1 });

      await expect(service.update(1, { title: 'New' }, owner)).resolves.toBe(post);
      expect(repo.update).toHaveBeenCalledWith(1, { title: 'New' });
    });

    it("lets an admin update someone else's post", async () => {
      repo.findOne!.mockResolvedValue(post);

      await expect(service.update(1, { title: 'New' }, admin)).resolves.toBe(post);
      expect(repo.update).toHaveBeenCalledWith(1, { title: 'New' });
    });

    it("throws ForbiddenException for someone else's post", async () => {
      repo.findOne!.mockResolvedValue(post);

      await expect(
        service.update(1, { title: 'New' }, stranger),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when the post does not exist', async () => {
      repo.findOne!.mockResolvedValue(null);

      await expect(
        service.update(1, { title: 'New' }, owner),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repo.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    const post = { id: 1, authorId: owner.id } as Post;

    it('deletes by id', async () => {
      repo.findOne!.mockResolvedValue(post);

      await expect(service.remove(1, owner)).resolves.toBeUndefined();
      expect(repo.delete).toHaveBeenCalledWith(1);
    });

    it("lets an admin delete someone else's post", async () => {
      repo.findOne!.mockResolvedValue(post);

      await expect(service.remove(1, admin)).resolves.toBeUndefined();
      expect(repo.delete).toHaveBeenCalledWith(1);
    });

    it("throws ForbiddenException for someone else's post", async () => {
      repo.findOne!.mockResolvedValue(post);

      await expect(service.remove(1, stranger)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(repo.delete).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when the post does not exist', async () => {
      repo.findOne!.mockResolvedValue(null);

      await expect(service.remove(1, owner)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(repo.delete).not.toHaveBeenCalled();
    });
  });
});
