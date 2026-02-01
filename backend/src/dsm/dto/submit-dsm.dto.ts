import { IsString, IsNotEmpty, IsDateString, IsIn } from 'class-validator';

export class SubmitDsmDto {
  @IsDateString()
  @IsNotEmpty()
  date: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(['Focus Today', 'Completed (Since Last Update)'])
  type: 'Focus Today' | 'Completed (Since Last Update)';

  @IsString()
  @IsNotEmpty()
  text: string;
}

