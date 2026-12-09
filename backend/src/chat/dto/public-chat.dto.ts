import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class PublicChatHistoryItemDto {
  @IsIn(['USER', 'ASSISTANT'])
  role!: 'USER' | 'ASSISTANT';

  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  content!: string;
}

export class PublicChatDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  message!: string;

  @IsOptional()
  @IsBoolean()
  newSession?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => PublicChatHistoryItemDto)
  history?: PublicChatHistoryItemDto[];
}
