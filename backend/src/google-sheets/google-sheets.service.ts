import { Injectable, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { google, sheets_v4 } from 'googleapis';
import * as fs from 'fs';
import * as path from 'path';

export interface DsmSubmission {
  userName: string;
  date: string;
  type: 'Focus Today' | 'Completed (Since Last Update)';
  text: string;
}

@Injectable()
export class GoogleSheetsService {
  private sheets: sheets_v4.Sheets | null = null;
  private spreadsheetId: string | null = null;
  private initialized = false;

  constructor(private configService: ConfigService) {
  }

  private initialize(): void {
    if (this.initialized) {
      return;
    }

    try {
      const credentials = this.getServiceAccountCredentials();
      const auth = new google.auth.GoogleAuth({
        credentials,
        scopes: ['https://www.googleapis.com/auth/spreadsheets'],
      });

      this.sheets = google.sheets({ version: 'v4', auth });
      this.spreadsheetId = this.configService.get<string>('GOOGLE_SHEET_ID');
      
      if (!this.spreadsheetId) {
        throw new Error('GOOGLE_SHEET_ID environment variable is required');
      }

      this.initialized = true;
    } catch (error) {
      this.initialized = false;
      throw error;
    }
  }

  private getSheets(): sheets_v4.Sheets {
    if (!this.sheets) {
      this.initialize();
    }
    if (!this.sheets) {
      throw new InternalServerErrorException('Failed to initialize Google Sheets service. Please check your configuration.');
    }
    return this.sheets;
  }

  private getSpreadsheetId(): string {
    if (!this.spreadsheetId) {
      this.initialize();
    }
    if (!this.spreadsheetId) {
      throw new InternalServerErrorException('GOOGLE_SHEET_ID environment variable is required');
    }
    return this.spreadsheetId;
  }

  private getServiceAccountCredentials(): any {
    const credentialsJson = this.configService.get<string>('GOOGLE_SERVICE_ACCOUNT_JSON');
    
    if (!credentialsJson) {
      throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON environment variable is required');
    }

    try {
      return JSON.parse(credentialsJson);
    } catch (error) {
      try {
        const decoded = Buffer.from(credentialsJson, 'base64').toString('utf8');
        return JSON.parse(decoded);
      } catch (base64Error) {
        const credentialsPath = path.resolve(credentialsJson);
        
        if (fs.existsSync(credentialsPath)) {
          return JSON.parse(fs.readFileSync(credentialsPath, 'utf8'));
        }
        
        throw new Error('Invalid GOOGLE_SERVICE_ACCOUNT_JSON. Must be JSON string, base64 encoded JSON, or file path.');
      }
    }
  }

  private async getUserColumnMap(): Promise<Map<string, number>> {
    try {
      const sheets = this.getSheets();
      const spreadsheetId = this.getSpreadsheetId();
      
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: '1:1',
      });

      const headerRow = response.data.values?.[0] || [];
      const userColumnMap = new Map<string, number>();

      for (let i = 2; i < headerRow.length; i++) {
        const userName = headerRow[i]?.toString().trim();
        if (userName) {
          userColumnMap.set(userName, i + 1);
          userColumnMap.set(userName.toLowerCase(), i + 1);
        }
      }

      return userColumnMap;
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to read sheet headers: ${error.message}`,
      );
    }
  }

  private findUserColumn(
    userColumnMap: Map<string, number>,
    userName: string,
  ): number | null {
    const normalizedUserName = userName.trim();
    const lowerUserName = normalizedUserName.toLowerCase();

    if (userColumnMap.has(normalizedUserName)) {
      return userColumnMap.get(normalizedUserName) ?? null;
    }

    if (userColumnMap.has(lowerUserName)) {
      return userColumnMap.get(lowerUserName) ?? null;
    }

    const firstName = normalizedUserName.split(' ')[0];
    if (firstName && firstName !== normalizedUserName) {
      if (userColumnMap.has(firstName)) {
        return userColumnMap.get(firstName) ?? null;
      }
      if (userColumnMap.has(firstName.toLowerCase())) {
        return userColumnMap.get(firstName.toLowerCase()) ?? null;
      }
    }

    for (const [headerName, columnIndex] of userColumnMap.entries()) {
      const headerLower = headerName.toLowerCase();
      const userLower = lowerUserName;
      const userFirstName = firstName.toLowerCase();

      if (
        headerLower.includes(userFirstName) ||
        userLower.includes(headerLower) ||
        headerLower === userFirstName ||
        userFirstName === headerLower
      ) {
        return columnIndex;
      }
    }

    return null;
  }

  private async findRowByDateAndType(
    date: string,
    type: string,
  ): Promise<number | null> {
    try {
      const sheets = this.getSheets();
      const spreadsheetId = this.getSpreadsheetId();
      
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: 'A:B',
      });

      const rows = response.data.values || [];
      
      for (let i = 1; i < rows.length; i++) {
        const rowDate = rows[i]?.[0]?.toString().trim();
        const rowType = rows[i]?.[1]?.toString().trim();
        
        if (rowDate === date && rowType === type) {
          return i + 1;
        }
      }

      return null;
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to search sheet: ${error.message}`,
      );
    }
  }

  private async isCellEmpty(row: number, column: number): Promise<boolean> {
    try {
      const sheets = this.getSheets();
      const spreadsheetId = this.getSpreadsheetId();
      const columnLetter = this.numberToColumnLetter(column);
      const range = `${columnLetter}${row}`;
      
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range,
      });

      const values = response.data.values;
      return !values || values.length === 0 || !values[0]?.[0]?.toString().trim();
    } catch (error) {
      return true;
    }
  }

  private numberToColumnLetter(column: number): string {
    let result = '';
    while (column > 0) {
      column--;
      result = String.fromCharCode(65 + (column % 26)) + result;
      column = Math.floor(column / 26);
    }
    return result;
  }

  async submitDsmUpdate(submission: DsmSubmission): Promise<void> {
    try {
      const userColumnMap = await this.getUserColumnMap();
      const userColumn = this.findUserColumn(userColumnMap, submission.userName);

      if (!userColumn) {
        const sheets = this.getSheets();
        const spreadsheetId = this.getSpreadsheetId();
        const headerResponse = await sheets.spreadsheets.values.get({
          spreadsheetId,
          range: '1:1',
        });
        const headerRow = headerResponse.data.values?.[0] || [];
        const uniqueNames = Array.from(new Set(
          headerRow.slice(2).map((name: any) => name?.toString().trim()).filter(Boolean)
        ));

        throw new BadRequestException(
          `User "${submission.userName}" not found in sheet header. ` +
          `Available names in sheet: ${uniqueNames.join(', ')}. ` +
          `The system will match by first name or full name (case-insensitive). ` +
          `Please ensure your Google profile name matches one of these names.`,
        );
      }

      const row = await this.findRowByDateAndType(submission.date, submission.type);

      if (!row) {
        throw new BadRequestException(
          `No row found for date "${submission.date}" and type "${submission.type}". Please ensure the date and type exist in the sheet.`,
        );
      }

      const isEmpty = await this.isCellEmpty(row, userColumn);
      
      const sheets = this.getSheets();
      const spreadsheetId = this.getSpreadsheetId();
      const columnLetter = this.numberToColumnLetter(userColumn);
      const range = `${columnLetter}${row}`;

      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [[submission.text]],
        },
      });
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException(
        `Failed to update Google Sheet: ${error.message}`,
      );
    }
  }

  async checkExistingSubmission(
    userName: string,
    date: string,
    type: string,
  ): Promise<boolean> {
    try {
      const userColumnMap = await this.getUserColumnMap();
      const userColumn = this.findUserColumn(userColumnMap, userName);

      if (!userColumn) {
        return false;
      }

      const row = await this.findRowByDateAndType(date, type);
      if (!row) {
        return false;
      }

      return !(await this.isCellEmpty(row, userColumn));
    } catch (error) {
      return false;
    }
  }

  async getExistingSubmission(
    userName: string,
    date: string,
    type: string,
  ): Promise<string | null> {
    try {
      const userColumnMap = await this.getUserColumnMap();
      const userColumn = this.findUserColumn(userColumnMap, userName);

      if (!userColumn) {
        return null;
      }

      const row = await this.findRowByDateAndType(date, type);
      if (!row) {
        return null;
      }

      const isEmpty = await this.isCellEmpty(row, userColumn);
      if (isEmpty) {
        return null;
      }

      const sheets = this.getSheets();
      const spreadsheetId = this.getSpreadsheetId();
      const columnLetter = this.numberToColumnLetter(userColumn);
      const range = `${columnLetter}${row}`;

      const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range,
      });

      const values = response.data.values;
      if (values && values.length > 0 && values[0]?.[0]) {
        return values[0][0].toString().trim();
      }

      return null;
    } catch (error) {
      return null;
    }
  }
}

