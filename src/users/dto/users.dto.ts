import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PaginationMeta } from '../../common/dto/common.dto';
import { PASSWORD_MESSAGE, PASSWORD_RULE } from '../../auth/dto/auth.dto';
import { Role } from '../user.entity';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class UpdateProfileDto {
  @IsOptional()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName?: string;

  @IsOptional()
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName?: string;

  /** Envía null para borrarlo. @example +52 55 1234 5678 */
  @IsOptional()
  @trim()
  @Matches(/^\+?[0-9 ()-]{7,30}$/, { message: 'Teléfono inválido' })
  phone?: string | null;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @IsString()
  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  newPassword: string;
}

export class ListUsersQueryDto extends PaginationQueryDto {
  /** Busca en email, nombre y apellido */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsEnum(Role)
  role?: Role;
}

export class UpdateRoleDto {
  @IsEnum(Role)
  role: Role;
}

export class ProfileResponse {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

export class PaginatedUsersResponse {
  data: ProfileResponse[];
  meta: PaginationMeta;
}
