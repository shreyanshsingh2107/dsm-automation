import { Injectable, ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { GoogleSheetsService } from '../google-sheets/google-sheets.service';

export interface GoogleUser {
  email: string;
  name: string;
  picture?: string;
  accessToken?: string;
}

export interface JwtPayload {
  email: string;
  name: string;
  sub: string;
  isAdmin: boolean;
}

@Injectable()
export class AuthService {
  constructor(
    private jwtService: JwtService,
    private googleSheetsService: GoogleSheetsService,
  ) {}

  async login(user: GoogleUser) {
    const isAllowed = await this.googleSheetsService.isUserAllowed(user.email, user.accessToken);
    
    if (!isAllowed) {
      throw new ForbiddenException(
        `Access denied. Your email "${user.email}" does not have access to the Google Sheet. ` +
        `Please contact the administrator to grant you access to the sheet. ` 
      );
    }

    const isAdmin = await this.googleSheetsService.isUserAdmin(user.email, user.name);

    const payload: JwtPayload = {
      email: user.email,
      name: user.name,
      sub: user.email,
      isAdmin,
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        email: user.email,
        name: user.name,
        picture: user.picture,
        isAdmin,
      },
    };
  }

  async validateUser(payload: JwtPayload) {
    return {
      email: payload.email,
      name: payload.name,
      isAdmin: payload.isAdmin || false,
    };
  }
}

