import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { GoogleSheetsModule } from '../google-sheets/google-sheets.module';

@Module({
  imports: [GoogleSheetsModule],
  controllers: [AdminController],
})
export class AdminModule {}

