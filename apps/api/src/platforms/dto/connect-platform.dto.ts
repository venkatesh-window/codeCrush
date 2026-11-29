import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ConnectPlatformDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  username?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  handle?: string;
}
