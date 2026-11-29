import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdatePlatformAccountDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  username?: string;
}
