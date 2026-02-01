import { Module } from '@nestjs/common';
import { DsmController } from './dsm.controller';
import { DsmService } from './dsm.service';
import { GoogleSheetsModule } from '../google-sheets/google-sheets.module';

@Module({
  imports: [GoogleSheetsModule],
  controllers: [DsmController],
  providers: [DsmService],
  exports: [DsmService],
})
export class DsmModule {}

