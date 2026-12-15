import type { UserRole } from '../../shared/index.js';

export const ROLES_KEY = 'lms_roles';

export const Roles = (
  ...roles: UserRole[]
): MethodDecorator & ClassDecorator => {
  const set = new Set(roles);
  return ((target: object, _key?: unknown, descriptor?: PropertyDescriptor) => {
    Reflect.defineMetadata(
      ROLES_KEY,
      set,
      descriptor ? descriptor.value : target,
    );
  }) as MethodDecorator & ClassDecorator;
};
