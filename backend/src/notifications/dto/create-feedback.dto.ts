import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateFeedbackDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  subject?: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập nội dung phản ánh.' })
  @MaxLength(2000)
  content!: string;
}
