import 'reflect-metadata'; // type info for plainToInstance (Nest loads it too, tests don't)
import { plainToInstance } from 'class-transformer';
import { IsIn, IsEnum, IsInt, IsNotEmpty, IsString, Max, Min, validateSync } from 'class-validator';

export enum Environment {
  Dev = 'dev',
  Test = 'test',
  Prod = 'prod',
}

// Every setting the API reads. A default (= ...) makes a setting optional.
export class EnvironmentVariables {
  @IsEnum(Environment)
  NODE_ENV: Environment; // no default: a server that forgets it must not run as dev

  @IsInt() @Min(1) @Max(65535)
  PORT: number = 3000;

  @IsString() @IsNotEmpty()
  DB_HOST: string;

  @IsInt() @Min(1) @Max(65535)
  DB_PORT: number;

  @IsString() @IsNotEmpty()
  DB_USER: string;

  @IsString() @IsNotEmpty()
  DB_PASS: string;

  @IsString() @IsNotEmpty()
  DB_NAME: string;

  @IsIn(['true', 'false'])
  DB_SSL: string = 'false';

  @IsString() @IsNotEmpty()
  JWT_SECRET: string;

  @IsInt() @Min(60)
  JWT_EXPIRES_IN: number = 3600; // seconds

  @IsString() @IsNotEmpty()
  CORS_ORIGIN: string = "*";
}

// ConfigModule calls this once, at startup, with everything from .env and the
// environment. Throwing stops the app before it serves a single request.
export function validateEnv(config: Record<string, unknown>) {
  // Every value in .env is a string. This turns "5432" into 5432, using the types above.
  const env = plainToInstance(EnvironmentVariables, config, { enableImplicitConversion: true });

  const errors = validateSync(env);
  if (errors.length > 0) {
    const problems = errors.flatMap((error) => Object.values(error.constraints ?? {}));
    throw new Error(`Invalid environment variables:\n- ${problems.join('\n- ')}`);
  }
  return env;
}
