import { Body, Controller, Get, Post } from '@nestjs/common';
import { AiService, ChatMessage } from './ai.service';

class ChatDto {
  prompt: string;
  history?: ChatMessage[];
  apiKey?: string;
}

@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Get('overview')
  async getOverview() {
    return this.aiService.getSystemKnowledge();
  }

  @Post('chat')
  async chat(@Body() body: ChatDto) {
    const prompt = body.prompt || '';
    const history = body.history || [];
    const apiKey = body.apiKey || '';
    const reply = await this.aiService.processChat(prompt, history, apiKey);
    return { reply };
  }
}
