import { IsIn, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class CreateGameDto {
  @IsIn(['SOLO', 'DUO'])
  mode!: 'SOLO' | 'DUO';

  @IsOptional()
  @IsIn(['EASY', 'MEDIUM', 'HARD'])
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
}

export class JoinGameDto {
  @IsString()
  @Length(4, 8)
  code!: string;
}

export class MoveDto {
  @IsInt()
  @Min(0)
  @Max(8)
  cell!: number;
}
