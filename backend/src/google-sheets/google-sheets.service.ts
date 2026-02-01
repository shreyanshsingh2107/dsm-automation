import { Injectable, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { google, sheets_v4 } from 'googleapis';
import { OAuth2Client } from 'google-auth-library';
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
        scopes: [
          'https://www.googleapis.com/auth/spreadsheets',
          'https://www.googleapis.com/auth/drive.readonly',
          'https://www.googleapis.com/auth/drive',
        ],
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

  async isUserAllowed(userEmail: string, userAccessToken?: string): Promise<boolean> {
    try {
      const spreadsheetId = this.getSpreadsheetId();
      const emailLower = userEmail.toLowerCase().trim();
      
      let auth;
      let drive;
      
      if (userAccessToken) {
        const oauth2Client = new OAuth2Client();
        oauth2Client.setCredentials({ access_token: userAccessToken });
        drive = google.drive({ version: 'v3', auth: oauth2Client });
      } else {
        this.initialize();
        const credentials = this.getServiceAccountCredentials();
        auth = new google.auth.GoogleAuth({
          credentials,
          scopes: [
            'https://www.googleapis.com/auth/spreadsheets',
            'https://www.googleapis.com/auth/drive.readonly',
          ],
        });
        drive = google.drive({ version: 'v3', auth });
      }
      
      try {
        const file = await drive.files.get({
          fileId: spreadsheetId,
          fields: 'owners(emailAddress,displayName)',
        });

        if (file.data.owners && file.data.owners.length > 0) {
          for (const owner of file.data.owners) {
            if (owner.emailAddress) {
              const ownerEmailLower = owner.emailAddress.toLowerCase().trim();
              if (ownerEmailLower === emailLower) {
                return true;
              }
            }
          }
        }
      } catch (fileError) {
        console.error('Error checking file owners:', fileError.message);
      }
      
      try {
        const permissions = await drive.permissions.list({
          fileId: spreadsheetId,
          fields: 'permissions(emailAddress,role,type)',
        });

        if (permissions.data.permissions) {
          for (const permission of permissions.data.permissions) {
            if (permission.type === 'user' && permission.emailAddress) {
              const permEmailLower = permission.emailAddress.toLowerCase().trim();
              if (permEmailLower === emailLower) {
                return true;
              }
            }
          }
        }
      } catch (permError) {
        console.error('Error checking permissions:', permError.message);
      }

      return false;
    } catch (error) {
      console.error('Error in isUserAllowed:', error.message);
      return false;
    }
  }

  async isUserAdmin(userEmail: string, userName: string): Promise<boolean> {
    try {
      const adminEmails = this.configService.get<string>('ADMIN_EMAILS');
      if (adminEmails) {
        const adminEmailList = adminEmails.split(',').map(email => email.trim().toLowerCase());
        if (adminEmailList.includes(userEmail.toLowerCase())) {
          return true;
        }
      }

      const adminNames = this.configService.get<string>('ADMIN_NAMES');
      if (adminNames) {
        const adminNameList = adminNames.split(',').map(name => name.trim().toLowerCase());
        if (adminNameList.includes(userName.toLowerCase())) {
          return true;
        }
      }

      return false;
    } catch (error) {
      return false;
    }
  }


  async getAllowedUserNames(): Promise<string[]> {
    try {
      const sheets = this.getSheets();
      const spreadsheetId = this.getSpreadsheetId();
      
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: '1:1',
      });

      const headerRow = response.data.values?.[0] || [];
      const userNames: string[] = [];

      for (let i = 2; i < headerRow.length; i++) {
        const userName = headerRow[i]?.toString().trim();
        if (userName) {
          userNames.push(userName);
        }
      }

      return userNames;
    } catch (error) {
      return [];
    }
  }

  async addUserToSheet(userName: string, userEmail?: string, team?: string): Promise<void> {
    try {
      const sheets = this.getSheets();
      const spreadsheetId = this.getSpreadsheetId();
      
      const headerResponse = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: '1:1',
      });

      const headerRow = headerResponse.data.values?.[0] || [];
      const nextColumnIndex = headerRow.length;
      const columnLetter = this.numberToColumnLetter(nextColumnIndex + 1);

      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `${columnLetter}1`,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [[userName]],
        },
      });

      if (userEmail) {
        try {
          const credentials = this.getServiceAccountCredentials();
          const auth = new google.auth.GoogleAuth({
            credentials,
            scopes: [
              'https://www.googleapis.com/auth/spreadsheets',
              'https://www.googleapis.com/auth/drive',
            ],
          });
          
          const drive = google.drive({ version: 'v3', auth });
          
          await drive.permissions.create({
            fileId: spreadsheetId,
            requestBody: {
              role: 'writer',
              type: 'user',
              emailAddress: userEmail.trim(),
            },
          });
        } catch (shareError) {
          console.error('Error sharing sheet with user:', shareError.message);
        }
      }

      if (team) {
        const teamColors: { [key: string]: { red: number; green: number; blue: number } } = {
          sangam: { red: 0.75, green: 0.85, blue: 0.95 },
          payout: { red: 0.95, green: 0.85, blue: 0.75 },
          qa: { red: 0.8, green: 0.95, blue: 0.85 },
          ai: { red: 0.9, green: 0.8, blue: 0.95 },
        };

        const color = teamColors[team.toLowerCase()];
        if (color) {
          const spreadsheet = await sheets.spreadsheets.get({
            spreadsheetId,
            fields: 'sheets.properties(sheetId,gridProperties)',
          });
          
          const sheetId = spreadsheet.data.sheets?.[0]?.properties?.sheetId || 0;
          const columnIndex = nextColumnIndex;
          const gridProperties = spreadsheet.data.sheets?.[0]?.properties?.gridProperties;
          const maxRows = gridProperties?.rowCount || 1000;
          
          await sheets.spreadsheets.batchUpdate({
            spreadsheetId,
            requestBody: {
              requests: [
                {
                  repeatCell: {
                    range: {
                      sheetId,
                      startRowIndex: 0,
                      endRowIndex: maxRows,
                      startColumnIndex: columnIndex,
                      endColumnIndex: columnIndex + 1,
                    },
                    cell: {
                      userEnteredFormat: {
                        backgroundColor: color,
                      },
                    },
                    fields: 'userEnteredFormat(backgroundColor)',
                  },
                },
                {
                  repeatCell: {
                    range: {
                      sheetId,
                      startRowIndex: 0,
                      endRowIndex: 1,
                      startColumnIndex: columnIndex,
                      endColumnIndex: columnIndex + 1,
                    },
                    cell: {
                      userEnteredFormat: {
                        textFormat: {
                          foregroundColor: { red: 0, green: 0, blue: 0 },
                          bold: true,
                        },
                      },
                    },
                    fields: 'userEnteredFormat(textFormat)',
                  },
                },
              ],
            },
          });
        }
      }
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to add user to sheet: ${error.message}`,
      );
    }
  }

  async removeUserFromSheet(userName: string): Promise<void> {
    try {
      const userColumnMap = await this.getUserColumnMap();
      const userColumn = this.findUserColumn(userColumnMap, userName);

      if (!userColumn) {
        throw new BadRequestException(`User "${userName}" not found in sheet`);
      }

      const sheets = this.getSheets();
      const spreadsheetId = this.getSpreadsheetId();
      
      try {
        const credentials = this.getServiceAccountCredentials();
        const auth = new google.auth.GoogleAuth({
          credentials,
          scopes: [
            'https://www.googleapis.com/auth/spreadsheets',
            'https://www.googleapis.com/auth/drive',
          ],
        });
        
        const drive = google.drive({ version: 'v3', auth });
        
        const permissions = await drive.permissions.list({
          fileId: spreadsheetId,
          fields: 'permissions(id,emailAddress,role,type)',
        });

        const userNameLower = userName.toLowerCase().trim();
        const userNameParts = userNameLower.split(' ');

        for (const permission of permissions.data.permissions || []) {
          if (
            permission.type === 'user' &&
            permission.emailAddress &&
            permission.role !== 'owner'
          ) {
            const emailLower = permission.emailAddress.toLowerCase();
            const emailUsername = emailLower.split('@')[0];
            
            if (
              emailUsername.includes(userNameParts[0]) ||
              userNameParts.some(part => emailUsername.includes(part)) ||
              emailUsername === userNameLower.replace(/\s+/g, '')
            ) {
              try {
                await drive.permissions.delete({
                  fileId: spreadsheetId,
                  permissionId: permission.id!,
                });
                break;
              } catch (deleteError) {
                console.error('Error deleting permission:', deleteError.message);
              }
            }
          }
        }
      } catch (shareError) {
        console.error('Error removing user access:', shareError.message);
      }
      
      const spreadsheet = await sheets.spreadsheets.get({
        spreadsheetId,
      });
      
      const sheetId = spreadsheet.data.sheets?.[0]?.properties?.sheetId || 0;

      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [
            {
              deleteDimension: {
                range: {
                  sheetId: sheetId,
                  dimension: 'COLUMNS',
                  startIndex: userColumn - 1,
                  endIndex: userColumn,
                },
              },
            },
          ],
        },
      });
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException(
        `Failed to remove user from sheet: ${error.message}`,
      );
    }
  }

  async getAllEntries(): Promise<any[]> {
    try {
      const sheets = this.getSheets();
      const spreadsheetId = this.getSpreadsheetId();
      
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: 'A:ZZ',
      });

      const rows = response.data.values || [];
      if (rows.length === 0) {
        return [];
      }

      const headerRow = rows[0] || [];
      const userColumns: { name: string; index: number }[] = [];
      
      for (let i = 2; i < headerRow.length; i++) {
        const userName = headerRow[i]?.toString().trim();
        if (userName) {
          userColumns.push({ name: userName, index: i });
        }
      }

      const entries: any[] = [];

      for (let rowIndex = 1; rowIndex < rows.length; rowIndex++) {
        const row = rows[rowIndex] || [];
        const date = row[0]?.toString().trim();
        const type = row[1]?.toString().trim();

        if (!date || !type) {
          continue;
        }

        for (const userCol of userColumns) {
          const entryText = row[userCol.index]?.toString().trim();
          if (entryText) {
            entries.push({
              date,
              type,
              userName: userCol.name,
              text: entryText,
              row: rowIndex + 1,
              column: userCol.index + 1,
            });
          }
        }
      }

      return entries;
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to get all entries: ${error.message}`,
      );
    }
  }
}

