import { AssistStatus } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class UpdateAssistDto {
  @IsEnum(AssistStatus)
  status!: AssistStatus;
}
