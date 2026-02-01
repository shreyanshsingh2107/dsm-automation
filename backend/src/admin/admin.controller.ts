import { Controller, Get, Post, Delete, Body, Param, UseGuards, Query, BadRequestException } from '@nestjs/common';
import { GoogleSheetsService } from '../google-sheets/google-sheets.service';
import { AdminGuard } from '../auth/guards/admin.guard';

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private googleSheetsService: GoogleSheetsService) {}

  @Get('users')
  async getUsers() {
    const users = await this.googleSheetsService.getAllowedUserNames();
    return { users };
  }

  @Post('users')
  async addUser(@Body() body: { name: string; email?: string; team?: string; grantAccess?: boolean }) {
    if (!body.name || !body.name.trim()) {
      throw new BadRequestException('User name is required');
    }
    
    const grantAccess = body.grantAccess !== false;
    
    if (grantAccess) {
      await this.googleSheetsService.addUserToSheet(body.name.trim(), body.email, body.team);
      return { 
        message: `User "${body.name}" added with access successfully`,
        accessGranted: true
      };
    } else {
      return { 
        message: `User "${body.name}" information saved (access not granted)`,
        accessGranted: false
      };
    }
  }

  @Delete('users/:name')
  async removeUser(@Param('name') name: string) {
    await this.googleSheetsService.removeUserFromSheet(decodeURIComponent(name));
    return { message: `User "${name}" removed successfully` };
  }

  @Get('entries')
  async getEntries(
    @Query('userName') userName?: string,
    @Query('date') date?: string,
    @Query('type') type?: string,
  ) {
    const allEntries = await this.googleSheetsService.getAllEntries();
    
    let filteredEntries = allEntries;
    
    if (userName) {
      filteredEntries = filteredEntries.filter(
        entry => entry.userName.toLowerCase().includes(userName.toLowerCase())
      );
    }
    
    if (date) {
      filteredEntries = filteredEntries.filter(entry => entry.date === date);
    }
    
    if (type) {
      filteredEntries = filteredEntries.filter(entry => entry.type === type);
    }

    return {
      total: filteredEntries.length,
      entries: filteredEntries,
    };
  }
}

