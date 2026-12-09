import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

// Usage: @Roles('OWNER', 'MANAGER') on a route or controller.
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
