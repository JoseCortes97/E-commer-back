import { Transform } from 'class-transformer';
import { IsEmail, IsJWT, IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const lower = () => Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value));
const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;
export const PASSWORD_MESSAGE = 'La contraseña debe tener entre 8 y 72 caracteres, con al menos una letra y un número';

export class RegisterDto {
  /** @example cliente@correo.com */
  @lower()
  @IsEmail({}, { message: 'Email inválido' })
  @MaxLength(255)
  email: string;

  /** @example Secreta123 */
  @IsString()
  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  password: string;

  /** @example Ana */
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName: string;

  /** @example López */
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName: string;
}

export class LoginDto {
  @lower()
  @IsEmail({}, { message: 'Email inválido' })
  email: string;

  @IsString()
  @MinLength(1)
  password: string;
}

export class RefreshTokenDto {
  @IsJWT()
  refreshToken: string;
}

export class AuthUserResponse {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
}

export class AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUserResponse;
}
