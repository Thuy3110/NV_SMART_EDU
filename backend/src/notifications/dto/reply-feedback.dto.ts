import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class ReplyFeedbackDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập nội dung phản hồi.' })
  @MaxLength(2000)
  content!: string;
}
