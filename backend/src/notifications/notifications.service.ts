import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import * as webpush from 'web-push';
import { GoogleSheetsService } from '../google-sheets/google-sheets.service';

interface PushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

interface UserSubscription {
  email: string;
  name: string;
  subscription: PushSubscription;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private userSubscriptions: Map<string, UserSubscription> = new Map();

  constructor(
    private configService: ConfigService,
    private googleSheetsService: GoogleSheetsService,
  ) {
    const publicKey = this.configService.get<string>('VAPID_PUBLIC_KEY');
    const privateKey = this.configService.get<string>('VAPID_PRIVATE_KEY');
    const subject = this.configService.get<string>('VAPID_SUBJECT') || 'mailto:admin@dsm-automation.com';

    if (publicKey && privateKey) {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      this.logger.log('Web Push initialized with VAPID keys');
    } else {
      this.logger.warn('VAPID keys not configured. Push notifications will not work.');
    }
  }

  subscribeUser(email: string, name: string, subscription: PushSubscription): void {
    this.userSubscriptions.set(email, { email, name, subscription });
    this.logger.log(`Push subscription registered for ${email}`);
    this.logger.log(`Total subscriptions: ${this.userSubscriptions.size}`);
  }

  unsubscribeUser(email: string): void {
    this.userSubscriptions.delete(email);
    this.logger.log(`Push subscription removed for ${email}`);
  }


  async sendNotification(
    email: string,
    title: string,
    body: string,
    data?: any,
  ): Promise<void> {
    const userSub = this.userSubscriptions.get(email);
    if (!userSub) {
      this.logger.warn(`No subscription found for ${email}`);
      return;
    }

    try {
      const payload = JSON.stringify({
        title,
        body,
        icon: '/icon-192x192.png',
        badge: '/icon-192x192.png',
        data: data || {},
      });

      await webpush.sendNotification(
        userSub.subscription,
        payload,
        {
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );
      this.logger.log(`Notification sent to ${email}: ${title}`);
    } catch (error) {
      this.logger.error(`Failed to send notification to ${email}:`, error);
      if (error.statusCode === 410 || error.statusCode === 404) {
        this.unsubscribeUser(email);
      }
    }
  }

  private async hasSubmittedToday(email: string, name: string): Promise<boolean> {
    try {
      const today = new Date().toISOString().split('T')[0];
      const hasFocusToday = await this.googleSheetsService.checkExistingSubmission(
        name,
        today,
        'Focus Today',
      );
      const hasCompleted = await this.googleSheetsService.checkExistingSubmission(
        name,
        today,
        'Completed (Since Last Update)',
      );
      return hasFocusToday || hasCompleted;
    } catch (error) {
      this.logger.error(`Error checking submission for ${email}:`, error);
      return false;
    }
  }

  @Cron('30 10 * * *', {
    name: 'daily-dsm-reminder',
    timeZone: 'Asia/Kolkata',
  })
  async handleDailyReminder() {
    this.logger.log('Running daily DSM reminder cron job...');
    this.logger.log(`Current time: ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })} IST`);
    this.logger.log(`Total subscriptions: ${this.userSubscriptions.size}`);

    const today = new Date().toISOString().split('T')[0];
    
    if (this.userSubscriptions.size === 0) {
      this.logger.warn('No users subscribed to push notifications');
      return;
    }
    
    for (const [email, userSub] of this.userSubscriptions.entries()) {
      try {
        this.logger.log(`Checking submission for ${email} (${userSub.name})...`);
        const hasSubmitted = await this.hasSubmittedToday(email, userSub.name);
        this.logger.log(`User ${email} has submitted: ${hasSubmitted}`);
        
        if (!hasSubmitted) {
          this.logger.log(`Sending reminder notification to ${email}...`);
          await this.sendNotification(
            email,
            'DSM Reminder',
            `Hi ${userSub.name}, don't forget to submit your Daily Status Meeting update for ${today}!`,
            {
              url: '/',
              date: today,
            },
          );
          this.logger.log(`Reminder sent successfully to ${email}`);
        } else {
          this.logger.log(`User ${email} already submitted, skipping notification`);
        }
      } catch (error) {
        this.logger.error(`Error processing reminder for ${email}:`, error);
      }
    }

    this.logger.log('Daily reminder cron job completed');
  }


  getVapidPublicKey(): string {
    return this.configService.get<string>('VAPID_PUBLIC_KEY') || '';
  }
}

