import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

export interface GoogleUser {
  email: string;
  name: string;
  picture?: string;
}

export interface JwtPayload {
  email: string;
  name: string;
  sub: string;
}

@Injectable()
export class AuthService {
  constructor(private jwtService: JwtService) {}

  async login(user: GoogleUser) {
    const payload: JwtPayload = {
      email: user.email,
      name: user.name,
      sub: user.email,
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        email: user.email,
        name: user.name,
        picture: user.picture,
      },
    };
  }

  async validateUser(payload: JwtPayload) {
    return {
      email: payload.email,
      name: payload.name,
    };
  }
}

