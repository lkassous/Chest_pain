import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PublicChatDto } from './dto/public-chat.dto.js';
import { PublicChatService } from './public-chat.service.js';

@Controller('chat')
export class PublicChatController {
  constructor(private readonly publicChatService: PublicChatService) {}

  @Post('public')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  answer(@Body() dto: PublicChatDto) {
    return this.publicChatService.answer(dto);
  }
}
