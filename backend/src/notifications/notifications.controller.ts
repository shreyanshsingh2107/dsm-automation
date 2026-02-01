import { Controller, Post, Body, Delete, Req, UseGuards, Get } from '@nestjs/common';
import { Request } from 'express';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface PushSubscriptionDto {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

@Controller('notifications')
export class NotificationsController {
  constructor(private notificationsService: NotificationsService) {}

  @Get('vapid-key')
  getVapidKey() {
    return {
      publicKey: this.notificationsService.getVapidPublicKey(),
    };
  }

  @Post('subscribe')
  @UseGuards(JwtAuthGuard)
  subscribe(@Body() subscription: PushSubscriptionDto, @Req() req: Request) {
    const user = req.user as any;
    this.notificationsService.subscribeUser(
      user.email,
      user.name,
      subscription,
    );
    return { 
      message: 'Successfully subscribed to push notifications',
      email: user.email,
    };
  }

  @Delete('unsubscribe')
  @UseGuards(JwtAuthGuard)
  unsubscribe(@Req() req: Request) {
    const user = req.user as any;
    this.notificationsService.unsubscribeUser(user.email);
    return { message: 'Successfully unsubscribed from push notifications' };
  }

}

