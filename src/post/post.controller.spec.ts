import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { PostController } from './post.controller.js';
import { PostService } from './post.service.js';
import { Post } from './entities/post.entity.js';
import type { AuthUser } from '../auth/auth.types.js';
import { Role } from '../user/role.enum.js';
import {
  MockRepository,
  mockRepositoryProvider,
} from '../test/mock-repository.js';

const user: AuthUser = { id: 7, email: 'ann@example.com', role: Role.User };

describe('PostController', () => {
  let controller: PostController;
  let repo: MockRepository<Post>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PostController],
      providers: [PostService, mockRepositoryProvider(Post)],
    }).compile();

    controller = module.get<PostController>(PostController);
    repo = module.get<MockRepository<Post>>(getRepositoryToken(Post));
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('create saves the post under the current user', async () => {
    const dto = { title: 'Hi', content: 'Hello' };
    const post = { id: 1, ...dto, authorId: user.id } as Post;
    repo.create!.mockReturnValue(post);
    repo.save!.mockResolvedValue(post);
    repo.findOne!.mockResolvedValue(post);

    await expect(controller.create(dto, user)).resolves.toBe(post);
    expect(repo.create).toHaveBeenCalledWith({ ...dto, authorId: user.id });
  });

  it('findAll returns posts from the repository', async () => {
    const posts = [{ id: 1 }] as Post[];
    repo.find!.mockResolvedValue(posts);

    await expect(controller.findAll()).resolves.toBe(posts);
  });

  it('findOne returns the post', async () => {
    const post = { id: 2 } as Post;
    repo.findOne!.mockResolvedValue(post);

    await expect(controller.findOne(2)).resolves.toBe(post);
  });

  it('findOne throws NotFoundException when missing', async () => {
    repo.findOne!.mockResolvedValue(null);

    await expect(controller.findOne(2)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('update updates and returns the post', async () => {
    const post = { id: 3, title: 'New', authorId: user.id } as Post;
    repo.update!.mockResolvedValue({ affected: 1 });
    repo.findOne!.mockResolvedValue(post);

    await expect(controller.update(3, { title: 'New' }, user)).resolves.toBe(post);
    expect(repo.update).toHaveBeenCalledWith(3, { title: 'New' });
  });

  it('remove deletes the post', async () => {
    repo.findOne!.mockResolvedValue({ id: 4, authorId: user.id } as Post);
    repo.delete!.mockResolvedValue({ affected: 1 });

    await controller.remove(4, user);
    expect(repo.delete).toHaveBeenCalledWith(4);
  });
});
