import { Injectable } from '@nestjs/common';
import { User, UserRole } from '../generated/prisma/postgres/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type PublicUser = Omit<User, 'passwordHash'>;
export type UserProfile = Pick<User, 'id' | 'firstName' | 'lastName' | 'email' | 'role' | 'isActive' | 'createdAt' | 'lastLoginAt'>;

const userProfileSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
  lastLoginAt: true,
} as const;

export interface CreateUserInput {
  firstName: string;
  lastName: string;
  email: string;
  passwordHash: string;
}

export interface UpdateProfileInput {
  firstName: string;
  lastName: string;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<PublicUser | null> {
    return this.prisma.user.findUnique({
      where: { id },
      omit: { passwordHash: true },
    });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  create(input: CreateUserInput): Promise<User> {
    return this.prisma.user.create({
      data: {
        ...input,
        role: UserRole.USER,
      },
    });
  }

  updateLastLogin(id: string): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data: { lastLoginAt: new Date() },
    });
  }

  updateProfile(id: string, input: UpdateProfileInput): Promise<UserProfile> {
    return this.prisma.user.update({
      where: { id },
      data: input,
      select: userProfileSelect,
    });
  }

  toPublicUser(user: User): PublicUser {
    const { passwordHash: _passwordHash, ...publicUser } = user;
    return publicUser;
  }

  toUserProfile(user: PublicUser): UserProfile {
    const { id, firstName, lastName, email, role, isActive, createdAt, lastLoginAt } = user;
    return { id, firstName, lastName, email, role, isActive, createdAt, lastLoginAt };
  }
}
