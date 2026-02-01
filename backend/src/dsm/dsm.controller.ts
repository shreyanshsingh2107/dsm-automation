import { Controller, Post, Get, Body, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { DsmService } from './dsm.service';
import { SubmitDsmDto } from './dto/submit-dsm.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('dsm')
export class DsmController {
  constructor(private dsmService: DsmService) {}

  @Post('submit')
  @UseGuards(JwtAuthGuard)
  async submitDsm(@Body() dto: SubmitDsmDto, @Req() req: Request) {
    const user = req.user as any;
    return this.dsmService.submitDsmUpdate(dto, user);
  }

  @Get('existing')
  @UseGuards(JwtAuthGuard)
  async getExistingDsm(
    @Query('date') date: string,
    @Query('type') type: string,
    @Req() req: Request,
  ) {
    const user = req.user as any;
    return this.dsmService.getExistingDsmData(date, type, user);
  }
}

