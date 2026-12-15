import {
  Body,
  Param,
  Query,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { PipeTransform, Type } from '@nestjs/common';

const SCHEMA_PIPES = (): (Type<PipeTransform> | PipeTransform)[] => [
  new StandardSchemaValidationPipe(),
];

/** @Body dengan validasi zod (Standard Schema). */
export function ZBody<T>(schema: StandardSchemaV1<T>) {
  return Body({ schema: schema as StandardSchemaV1, pipes: SCHEMA_PIPES() });
}

/** @Query dengan validasi zod. */
export function ZQuery<T>(schema: StandardSchemaV1<T>) {
  return Query({ schema: schema as StandardSchemaV1, pipes: SCHEMA_PIPES() });
}

/** @Param(property) dengan validasi zod. */
export function ZParam<T>(property: string, schema: StandardSchemaV1<T>) {
  return Param(property, {
    schema: schema as StandardSchemaV1,
    pipes: SCHEMA_PIPES(),
  });
}
