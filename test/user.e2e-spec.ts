import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { Role } from '../src/user/role.enum.js';
import {
  createTestApp,
  resetDatabase,
  seedPost,
  seedUser,
} from './setup/app.js';
import { bearer, signUpAndLogin } from './setup/auth.js';

describe('UserController (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  beforeAll(async () => {
    ({ app, dataSource } = await createTestApp());
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /user', () => {
    const dto = { name: 'Ann', email: 'ann@example.com', password: 'secret123' };

    it('creates a user', async () => {
      const res = await request(app.getHttpServer())
        .post('/user')
        .send(dto)
        .expect(201);

      expect(res.body).toMatchObject({
        id: expect.any(Number),
        name: dto.name,
        email: dto.email,
        role: Role.User,
      });

      expect(res.body).not.toHaveProperty('password')
    });

    it('returns 409 when the email is already in use', async () => {
      await seedUser(dataSource, { email: dto.email });

      const res = await request(app.getHttpServer())
        .post('/user')
        .send(dto)
        .expect(409);

      expect(res.body.message).toBe('Email already in use');
    });

    it.each([
      ['a missing name', { ...dto, name: undefined }],
      ['an empty name', { ...dto, name: '' }],
      ['an invalid email', { ...dto, email: 'not-an-email' }],
      ['a short password', { ...dto, password: 'short' }],
      ['an unknown field', { ...dto, isAdmin: true }],
      ['a role', { ...dto, role: Role.Admin }],
    ])('rejects %s with 400', async (_, body) => {
      await request(app.getHttpServer()).post('/user').send(body).expect(400);
    });
  });

  describe('GET /user', () => {
    it('returns an empty list when there are no users', async () => {
      await request(app.getHttpServer()).get('/user').expect(200).expect([]);
    });

    it('returns all users without passwords', async () => {
      await seedUser(dataSource, { name: 'Ann' });
      await seedUser(dataSource, { name: 'Bob' });

      const res = await request(app.getHttpServer()).get('/user').expect(200);

      expect(res.body).toHaveLength(2);
      expect(res.body.map((u: { name: string }) => u.name).sort()).toEqual([
        'Ann',
        'Bob',
      ]);
      for (const user of res.body) {
        expect(user).not.toHaveProperty('password');
      }
    });
  });

  describe('GET /user/:id', () => {
    it('returns the user without the password', async () => {
      const user = await seedUser(dataSource);

      const res = await request(app.getHttpServer())
        .get(`/user/${user.id}`)
        .expect(200);

      expect(res.body).toEqual({
        id: user.id,
        name: user.name,
        email: user.email,
        role: Role.User,
      });
    });

    it('returns 404 for an unknown id', async () => {
      await request(app.getHttpServer()).get('/user/999').expect(404);
    });
  });

  describe('PATCH /user/:id', () => {
    it('updates the given fields and returns the user', async () => {
      const { user, token } = await signUpAndLogin(app);

      const res = await request(app.getHttpServer())
        .patch(`/user/${user.id}`)
        .set(bearer(token))
        .send({ name: 'Annie' })
        .expect(200);

      expect(res.body).toMatchObject({ id: user.id, name: 'Annie' });
    });

    it('returns 401 without a token', async () => {
      const user = await seedUser(dataSource);

      await request(app.getHttpServer())
        .patch(`/user/${user.id}`)
        .send({ name: 'Annie' })
        .expect(401);
    });

    it('rejects an invalid email with 400', async () => {
      const { user, token } = await signUpAndLogin(app);

      await request(app.getHttpServer())
        .patch(`/user/${user.id}`)
        .set(bearer(token))
        .send({ email: 'not-an-email' })
        .expect(400);
    });

    it('rejects a role with 400', async () => {
      const { user, token } = await signUpAndLogin(app);

      await request(app.getHttpServer())
        .patch(`/user/${user.id}`)
        .set(bearer(token))
        .send({ role: Role.Admin })
        .expect(400);
    });

    it("returns 403 for someone else's account", async () => {
      const { token } = await signUpAndLogin(app);
      const other = await seedUser(dataSource);

      await request(app.getHttpServer())
        .patch(`/user/${other.id}`)
        .set(bearer(token))
        .send({ name: 'Mine now' })
        .expect(403);
    });

    it('lets an admin update anyone', async () => {
      const admin = await signUpAndLogin(app, Role.Admin);
      const other = await seedUser(dataSource);

      await request(app.getHttpServer())
        .patch(`/user/${other.id}`)
        .set(bearer(admin.token))
        .send({ name: 'Renamed' })
        .expect(200);
    });

    // Anyone but an admin gets the 403 before the 404.
    it('returns 404 for an unknown id', async () => {
      const admin = await signUpAndLogin(app, Role.Admin);

      await request(app.getHttpServer())
        .patch('/user/999')
        .set(bearer(admin.token))
        .send({ name: 'Ghost' })
        .expect(404);
    });
  });

  describe('PATCH /user/:id/role', () => {
    it('lets an admin change a role', async () => {
      const admin = await signUpAndLogin(app, Role.Admin);
      const user = await seedUser(dataSource);

      const res = await request(app.getHttpServer())
        .patch(`/user/${user.id}/role`)
        .set(bearer(admin.token))
        .send({ role: Role.Admin })
        .expect(200);

      expect(res.body).toMatchObject({ id: user.id, role: Role.Admin });
    });

    it('returns 403 for a regular user', async () => {
      const { user, token } = await signUpAndLogin(app);

      await request(app.getHttpServer())
        .patch(`/user/${user.id}/role`)
        .set(bearer(token))
        .send({ role: Role.Admin })
        .expect(403);
    });

    it('returns 401 without a token', async () => {
      const user = await seedUser(dataSource);

      await request(app.getHttpServer())
        .patch(`/user/${user.id}/role`)
        .send({ role: Role.Admin })
        .expect(401);
    });

    it.each([
      ['an unknown role', { role: 'owner' }],
      ['a missing role', {}],
    ])('rejects %s with 400', async (_, body) => {
      const admin = await signUpAndLogin(app, Role.Admin);
      const user = await seedUser(dataSource);

      await request(app.getHttpServer())
        .patch(`/user/${user.id}/role`)
        .set(bearer(admin.token))
        .send(body)
        .expect(400);
    });

    it('returns 404 for an unknown id', async () => {
      const admin = await signUpAndLogin(app, Role.Admin);

      await request(app.getHttpServer())
        .patch('/user/999/role')
        .set(bearer(admin.token))
        .send({ role: Role.Admin })
        .expect(404);
    });
  });

  describe('DELETE /user/:id', () => {
    it('deletes the user', async () => {
      const { user, token } = await signUpAndLogin(app);

      await request(app.getHttpServer())
        .delete(`/user/${user.id}`)
        .set(bearer(token))
        .expect(204);
      await request(app.getHttpServer()).get(`/user/${user.id}`).expect(404);
    });

    it('returns 401 without a token', async () => {
      const user = await seedUser(dataSource);

      await request(app.getHttpServer()).delete(`/user/${user.id}`).expect(401);
      await request(app.getHttpServer()).get(`/user/${user.id}`).expect(200);
    });

    it("returns 403 for someone else's account", async () => {
      const { token } = await signUpAndLogin(app);
      const other = await seedUser(dataSource);

      await request(app.getHttpServer())
        .delete(`/user/${other.id}`)
        .set(bearer(token))
        .expect(403);
      await request(app.getHttpServer()).get(`/user/${other.id}`).expect(200);
    });

    it('returns 404 for an unknown id', async () => {
      const admin = await signUpAndLogin(app, Role.Admin);

      await request(app.getHttpServer())
        .delete('/user/999')
        .set(bearer(admin.token))
        .expect(404);
    });

    it('returns 400 for an id that is not a number', async () => {
      const { token } = await signUpAndLogin(app);

      await request(app.getHttpServer())
        .delete('/user/abc')
        .set(bearer(token))
        .expect(400);
    });

    it("cascades to the user's posts", async () => {
      const { user, token } = await signUpAndLogin(app);
      const post = await seedPost(dataSource, user.id);

      await request(app.getHttpServer())
        .delete(`/user/${user.id}`)
        .set(bearer(token))
        .expect(204);
      await request(app.getHttpServer()).get(`/post/${post.id}`).expect(404);
    });
  });
});
