import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { User } from '../../src/user/entities/user.entity.js';
import { Role } from '../../src/user/role.enum.js';

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function signUpAndLogin(
  app: INestApplication<App>,
  role = Role.User,
) {
  const creds = {
    email: `user-${crypto.randomUUID()}@example.com`,
    password: 'secret123',
  };
  const { body: user } = await request(app.getHttpServer())
    .post('/user')
    .send({ name: 'Ann', ...creds })
    .expect(201);

  if (role !== Role.User) {
    // The API can't make the first admin, so set it directly.
    await app.get(DataSource).getRepository(User).update(user.id, { role });
  }

  // Log in AFTER setting the role: the role is copied into the token at login.
  const { body } = await request(app.getHttpServer())
    .post('/auth/login')
    .send(creds)
    .expect(200);
  return {
    user: user as { id: number; name: string },
    token: body.access_token as string,
  };
}
