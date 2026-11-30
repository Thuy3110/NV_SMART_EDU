import { Body, Controller, Get, Post } from '@nestjs/common';
import { IsArray, IsOptional, IsString } from 'class-validator';
import { AiService, ChatMessage } from './ai.service';

export class ChatDto {
  @IsString()
  @IsOptional()
  prompt?: string;

  @IsArray()
  @IsOptional()
  history?: ChatMessage[];

  @IsString()
  @IsOptional()
  apiKey?: string;
}

export class GeneratePlosDto {
  @IsString()
  @IsOptional()
  majorName?: string;

  @IsString()
  @IsOptional()
  ctdtName?: string;

  @IsString()
  @IsOptional()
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
    const prompt = (body?.prompt || (body as any)?.message || (body as any)?.query || '').trim();
    const history = body?.history || [];
    const apiKey = body?.apiKey || '';
    const reply = await this.aiService.processChat(prompt, history, apiKey);
    return { reply };
  }

  @Post('generate-plos')
  async generatePlos(@Body() body: GeneratePlosDto) {
    const majorName = body?.majorName || '';
    const ctdtName = body?.ctdtName || '';
    const apiKey = body?.apiKey || '';
    const plos = await this.aiService.generatePlos(majorName, ctdtName, apiKey);
    return { plos };
  }
}
