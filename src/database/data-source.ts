import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { Post } from '../post/entities/post.entity.js';
import { User } from '../user/entities/user.entity.js';
import { databaseOptions } from './database.options.js';

// Only for the TypeORM command line. The app never imports this file.
process.loadEnvFile(); // no ConfigModule here, so read .env ourselves

export default new DataSource({
  ...databaseOptions(new ConfigService()),
  entities: [User, Post], // add every new entity here
});
