import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Brackets, Repository } from 'typeorm';
import { paginated } from '../common/dto/pagination.dto';
import { escapeLike } from '../common/utils/slug';
import { BCRYPT_ROUNDS } from '../auth/auth.service';
import { ChangePasswordDto, ListUsersQueryDto, ProfileResponse, UpdateProfileDto } from './dto/users.dto';
import { Role, User } from './user.entity';

const toProfile = (u: User): ProfileResponse => ({
  id: u.id,
  email: u.email,
  firstName: u.firstName,
  lastName: u.lastName,
  phone: u.phone,
  role: u.role,
  createdAt: u.createdAt,
  updatedAt: u.updatedAt,
});

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  async getProfile(userId: string): Promise<ProfileResponse> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return toProfile(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<ProfileResponse> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    if (dto.firstName !== undefined) user.firstName = dto.firstName;
    if (dto.lastName !== undefined) user.lastName = dto.lastName;
    if (dto.phone !== undefined) user.phone = dto.phone || null;
    return toProfile(await this.users.save(user));
  }

  /** Cambia la contraseña y cierra las demás sesiones (invalida el refresh token). */
  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    const user = await this.users
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.id = :id', { id: userId })
      .getOne();
    if (!user) throw new NotFoundException('Usuario no encontrado');
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('La contraseña actual no es correcta');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('La nueva contraseña debe ser distinta a la actual');
    }
    await this.users.update(userId, {
      passwordHash: await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS),
      refreshTokenHash: null,
    });
  }

  async list(query: ListUsersQueryDto) {
    const qb = this.users.createQueryBuilder('u');
    if (query.q) {
      const q = `%${escapeLike(query.q)}%`;
      qb.andWhere(
        new Brackets((w) =>
          w
            .where('u.email ILIKE :q', { q })
            .orWhere('u.firstName ILIKE :q', { q })
            .orWhere('u.lastName ILIKE :q', { q }),
        ),
      );
    }
    if (query.role) qb.andWhere('u.role = :role', { role: query.role });
    const [rows, total] = await qb
      .orderBy('u.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return paginated(rows.map(toProfile), total, query.page, query.limit);
  }

  async updateRole(actorId: string, userId: string, role: Role): Promise<ProfileResponse> {
    if (actorId === userId) {
      throw new BadRequestException('No puedes cambiar tu propio rol');
    }
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    user.role = role;
    return toProfile(await this.users.save(user));
  }
}
