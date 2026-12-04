import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { Role } from '../src/user/role.enum.js';
import { createTestApp, resetDatabase, seedPost } from './setup/app.js';
import { bearer, signUpAndLogin } from './setup/auth.js';

describe('PostController (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let author: { id: number; name: string };
  let token: string;

  beforeAll(async () => {
    ({ app, dataSource } = await createTestApp());
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
    ({ user: author, token } = await signUpAndLogin(app));
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /post', () => {
    const dto = () => ({ title: 'Hi', content: 'Hello' });

    it('creates a post', async () => {
      const res = await request(app.getHttpServer())
        .post('/post')
        .set(bearer(token))
        .send(dto())
        .expect(201);

      expect(res.body).toMatchObject({
        id: expect.any(Number),
        ...dto(),
        authorId: author.id,
        author: { id: author.id, name: author.name },
      });
    });

    it('returns 401 without a token', async () => {
      await request(app.getHttpServer()).post('/post').send(dto()).expect(401);
    });

    it.each([
      ['a missing title', { title: undefined }],
      ['an empty content', { content: '' }],
      ['an authorId', { authorId: 1 }],
      ['an unknown field', { likes: 5 }],
    ])('rejects %s with 400', async (_, override) => {
      await request(app.getHttpServer())
        .post('/post')
        .set(bearer(token))
        .send({ ...dto(), ...override })
        .expect(400);
    });
  });

  describe('GET /post', () => {
    it('returns an empty list when there are no posts', async () => {
      await request(app.getHttpServer()).get('/post').expect(200).expect([]);
    });

    it('returns all posts, newest first, with their authors', async () => {
      await seedPost(dataSource, author.id, { title: 'First' });
      await seedPost(dataSource, author.id, { title: 'Second' });

      const res = await request(app.getHttpServer()).get('/post').expect(200);

      expect(res.body.map((p: { title: string }) => p.title)).toEqual([
        'Second',
        'First',
      ]);
      // Only the author's id and name go out: no email, no password.
      expect(res.body[0].author).toEqual({ id: author.id, name: author.name });
    });
  });

  describe('GET /post/:id', () => {
    it('returns the post', async () => {
      const post = await seedPost(dataSource, author.id);

      await request(app.getHttpServer())
        .get(`/post/${post.id}`)
        .expect(200)
        .expect({
          id: post.id,
          title: post.title,
          content: post.content,
          authorId: author.id,
          author: { id: author.id, name: author.name },
        });
    });

    it('returns 404 for an unknown id', async () => {
      await request(app.getHttpServer()).get('/post/999').expect(404);
    });

    it('returns 400 for an id that is not a number', async () => {
      await request(app.getHttpServer()).get('/post/abc').expect(400);
    });
  });

  describe('PATCH /post/:id', () => {
    it('updates the given fields and returns the post', async () => {
      const post = await seedPost(dataSource, author.id);

      const res = await request(app.getHttpServer())
        .patch(`/post/${post.id}`)
        .set(bearer(token))
        .send({ title: 'Updated' })
        .expect(200);

      expect(res.body).toMatchObject({
        id: post.id,
        title: 'Updated',
        content: post.content,
      });
    });

    it("returns 403 for someone else's post", async () => {
      const post = await seedPost(dataSource, author.id);
      const other = await signUpAndLogin(app);
      await request(app.getHttpServer())
        .patch(`/post/${post.id}`)
        .set(bearer(other.token))
        .send({ title: 'Mine now' })
        .expect(403);
    });

    it('returns 404 for an unknown id', async () => {
      await request(app.getHttpServer())
        .patch('/post/999')
        .set(bearer(token))
        .send({ title: 'Ghost' })
        .expect(404);
    });
  });

  describe('DELETE /post/:id', () => {
    it('deletes the post but keeps the author', async () => {
      const post = await seedPost(dataSource, author.id);

      await request(app.getHttpServer())
        .delete(`/post/${post.id}`)
        .set(bearer(token))
        .expect(204)
        .expect({});
      await request(app.getHttpServer()).get(`/post/${post.id}`).expect(404);
      await request(app.getHttpServer()).get(`/user/${author.id}`).expect(200);
    });

    it("lets an admin delete anyone's post", async () => {
      const post = await seedPost(dataSource, author.id);
      const admin = await signUpAndLogin(app, Role.Admin);
      await request(app.getHttpServer())
        .delete(`/post/${post.id}`)
        .set(bearer(admin.token))
        .expect(204);
    });

    it('returns 404 for an unknown id', async () => {
      await request(app.getHttpServer())
        .delete('/post/999')
        .set(bearer(token))
        .expect(404);
    });
  });
});
