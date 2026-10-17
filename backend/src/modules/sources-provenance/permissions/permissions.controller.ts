import { Controller, Get } from '@nestjs/common';
import { ACTIONS, PERMISSION_MATRIX, RESOURCES, ROLES } from './permission-policy';

/**
 * `GET /api/v1/permissions` — publishes the policy so clients (for example
 * the front end) can hide actions a role cannot perform. It is documentation,
 * not enforcement: the server always checks again.
 */
@Controller('permissions')
export class PermissionsController {
  @Get()
  matrix() {
    return { roles: ROLES, actions: ACTIONS, resources: RESOURCES, matrix: PERMISSION_MATRIX };
  }
}
