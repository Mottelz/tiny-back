import { 
  BadRequestException, 
  ForbiddenException, 
  Injectable, 
  NotFoundException 
} from '@nestjs/common';
import { CreatePostDto } from './dto/create-post.dto.js';
import { UpdatePostDto } from './dto/update-post.dto.js';
import { InjectRepository } from '@nestjs/typeorm';
import { Post } from './entities/post.entity.js';
import { type FindOneOptions, QueryFailedError, Repository } from 'typeorm';
import type { AuthUser } from '../auth/auth.types.js';
import { Role } from '../user/role.enum.js';

const FK_VIOLATION = '23503';

// Every post goes out with its author's id and name (never the email).
const WITH_AUTHOR: FindOneOptions<Post> = {
  relations: { author: true },
  select: {
    id: true,
    title: true,
    content: true,
    authorId: true,
    author: { id: true, name: true },
  },
};

@Injectable()
export class PostService {
  constructor(@InjectRepository(Post) private readonly posts: Repository<Post>) {}

  async create(dto: CreatePostDto, authorId: number) {
    const post = this.posts.create({ ...dto, authorId });
    // Still needed: a token can outlive its user.
    const saved = await this.withAuthorCheck(authorId, () => this.posts.save(post));
    return this.findOne(saved.id);
  }

  findAll() {
    return this.posts.find({ ...WITH_AUTHOR, order: { id: 'DESC' } });
  }

  async findOne(id: number) {
    const post = await this.posts.findOne({ ...WITH_AUTHOR, where: { id } });
    if (!post) throw new NotFoundException();
    return post;
  }

  async update(id: number, dto: UpdatePostDto, user: AuthUser) {
    if (Object.keys(dto).length === 0) throw new BadRequestException('Nothing to update');
    await this.findOwned(id, user);
    await this.posts.update(id, dto);
    return this.findOne(id);
  }
  
  async remove(id: number, user: AuthUser) {
    await this.findOwned(id, user);
    await this.posts.delete(id);
  }


  private async findOwned(id: number, user: AuthUser) {
    const post = await this.findOne(id);
    if (post.authorId !== user.id && user.role !== Role.Admin) {
      throw new ForbiddenException('You can only change your own posts');
    }
    return post;
  }


  private async withAuthorCheck<T>(authorId: number, op: () => Promise<T>) {
    try {
      return await op();
    } catch (err) {
      if (err instanceof QueryFailedError && (err.driverError as { code?: string }).code === FK_VIOLATION) {
        throw new BadRequestException(`User ${authorId} does not exist`);
      }
      throw err;
    }
  }
}
