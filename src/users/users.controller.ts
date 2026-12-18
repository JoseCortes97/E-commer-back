import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/dto/common.dto';
import { CurrentUser, Roles } from '../common/decorators/auth.decorators';
import {
  ChangePasswordDto,
  ListUsersQueryDto,
  PaginatedUsersResponse,
  ProfileResponse,
  UpdateProfileDto,
  UpdateRoleDto,
} from './dto/users.dto';
import { Role } from './user.entity';
import { UsersService } from './users.service';

@ApiTags('Perfil')
@ApiBearerAuth()
@ApiErrors(400, 401)
@Controller('me')
export class ProfileController {
  constructor(private readonly users: UsersService) {}

  /** Perfil del usuario autenticado. */
  @Get()
  get(@CurrentUser('id') userId: string): Promise<ProfileResponse> {
    return this.users.getProfile(userId);
  }

  /** Actualiza nombre, apellido o teléfono. */
  @Patch()
  update(@CurrentUser('id') userId: string, @Body() dto: UpdateProfileDto): Promise<ProfileResponse> {
    return this.users.updateProfile(userId, dto);
  }

  /** Cambia la contraseña. Invalida el refresh token: el cliente debe volver a iniciar sesión al expirar el access token. */
  @HttpCode(HttpStatus.NO_CONTENT)
  @Patch('password')
  changePassword(@CurrentUser('id') userId: string, @Body() dto: ChangePasswordDto): Promise<void> {
    return this.users.changePassword(userId, dto);
  }
}

@ApiTags('Admin · Usuarios')
@ApiBearerAuth()
@ApiErrors(400, 401, 403, 404)
@Roles(Role.ADMIN)
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: UsersService) {}

  /** Lista usuarios con búsqueda y filtro por rol. */
  @Get()
  list(@Query() query: ListUsersQueryDto): Promise<PaginatedUsersResponse> {
    return this.users.list(query);
  }

  /** Cambia el rol de un usuario (no aplica sobre uno mismo). */
  @Patch(':id/role')
  updateRole(
    @CurrentUser('id') actorId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
  ): Promise<ProfileResponse> {
    return this.users.updateRole(actorId, id, dto.role);
  }
}
