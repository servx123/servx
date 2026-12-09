import { IsInt, IsString, Length, Max, Min } from 'class-validator';

export class AdjustPointsDto {
  // Positive adds points, negative removes them.
  @IsInt()
  @Min(-1000)
  @Max(1000)
  points!: number;

  @IsString()
  @Length(3, 120)
  note!: string;
}
