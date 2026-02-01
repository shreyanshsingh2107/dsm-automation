import { Injectable, BadRequestException, ForbiddenException } from '@nestjs/common';
import { GoogleSheetsService } from '../google-sheets/google-sheets.service';
import { SubmitDsmDto } from './dto/submit-dsm.dto';

export interface UserFromJwt {
  email: string;
  name: string;
  isAdmin?: boolean;
}

@Injectable()
export class DsmService {
  constructor(private googleSheetsService: GoogleSheetsService) {}

  async submitDsmUpdate(
    dto: SubmitDsmDto,
    user: UserFromJwt,
  ): Promise<{ message: string }> {
    const date = new Date(dto.date);
    if (isNaN(date.getTime())) {
      throw new BadRequestException('Invalid date format');
    }

    const formattedDate = date.toISOString().split('T')[0];

    await this.googleSheetsService.submitDsmUpdate({
      userName: user.name,
      date: formattedDate,
      type: dto.type,
      text: dto.text.trim(),
    });

    return {
      message: 'DSM update submitted successfully',
    };
  }

  async getExistingDsmData(
    date: string,
    type: string,
    user: UserFromJwt,
  ): Promise<{ text: string | null }> {
    const dateObj = new Date(date);
    if (isNaN(dateObj.getTime())) {
      throw new BadRequestException('Invalid date format');
    }

    const formattedDate = dateObj.toISOString().split('T')[0];

    const existingText = await this.googleSheetsService.getExistingSubmission(
      user.name,
      formattedDate,
      type,
    );

    return {
      text: existingText,
    };
  }
}

