import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { createTestApp, resetDatabase, seedPost } from './setup/app.js';
import { bearer, signUpAndLogin } from './setup/auth.js';

describe('Errors (e2e)', () => {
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

  // Every error, whoever threw it, has exactly these four fields.
  const shape = (statusCode: number, error: string, path: string) => ({
    statusCode,
    error,
    message: expect.anything(),
    path,
  });

  it('an unknown route', async () => {
    const res = await request(app.getHttpServer()).get('/nope').expect(404);
    expect(res.body).toEqual(shape(404, 'Not Found', '/nope'));
  });

  it('no token (the JWT guard)', async () => {
    const res = await request(app.getHttpServer()).post('/post').send({}).expect(401);
    expect(res.body).toEqual(shape(401, 'Unauthorized', '/post'));
  });

  it('a failed validation keeps its list of messages', async () => {
    const res = await request(app.getHttpServer()).post('/user').send({ name: 'Ann' }).expect(400);
    expect(res.body).toEqual(shape(400, 'Bad Request', '/user'));
    expect(res.body.message).toEqual(expect.arrayContaining([expect.any(String)]));
  });

  it('both kinds of 403 look the same', async () => {
    const { user, token } = await signUpAndLogin(app);
    const other = await signUpAndLogin(app);
    const post = await seedPost(dataSource, other.user.id);

    // From RolesGuard
    const fromGuard = await request(app.getHttpServer())
      .patch(`/user/${user.id}/role`)
      .set(bearer(token))
      .send({ role: 'admin' })
      .expect(403);
    expect(fromGuard.body).toEqual(shape(403, 'Forbidden', `/user/${user.id}/role`));

    // From PostService
    const fromService = await request(app.getHttpServer())
      .delete(`/post/${post.id}`)
      .set(bearer(token))
      .expect(403);
    expect(fromService.body).toEqual(shape(403, 'Forbidden', `/post/${post.id}`));
  });

  it('an empty update is a 400, not a 500', async () => {
    const { user, token } = await signUpAndLogin(app);
    const post = await seedPost(dataSource, user.id);

    const res = await request(app.getHttpServer())
      .patch(`/post/${post.id}`)
      .set(bearer(token))
      .send({})
      .expect(400);
    expect(res.body.message).toBe('Nothing to update');
  });
});
