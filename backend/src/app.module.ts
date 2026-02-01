import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { DsmModule } from './dsm/dsm.module';
import { GoogleSheetsModule } from './google-sheets/google-sheets.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AdminModule } from './admin/admin.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    AuthModule,
    DsmModule,
    GoogleSheetsModule,
    NotificationsModule,
    AdminModule,
  ],
})
export class AppModule {}

