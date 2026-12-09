import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditAction } from '../generated/prisma/postgres/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateConversationDto } from './dto/create-conversation.dto.js';

const DEFAULT_TITLE = 'Nouvelle conversation';

@Injectable()
export class ConversationsService {
  constructor(private readonly prisma: PrismaService) {}

  create(userId: string, dto: CreateConversationDto) {
    return this.prisma.$transaction(async (tx) => {
      const conversation = await tx.conversation.create({
        data: {
          userId,
          title: dto.title ?? DEFAULT_TITLE,
        },
        select: {
          id: true,
          title: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          action: AuditAction.CREATE_CONVERSATION,
          userId,
          entity: 'Conversation',
          entityId: conversation.id,
        },
      });

      return conversation;
    });
  }

  findAll(userId: string) {
    return this.prisma.conversation.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async findOne(userId: string, id: string) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id, userId },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
        messages: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            conversationId: true,
            role: true,
            content: true,
            createdAt: true,
            citations: {
              select: {
                id: true,
                title: true,
                url: true,
                sourceName: true,
              },
            },
          },
        },
      },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    return conversation;
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const conversation = await tx.conversation.findFirst({ where: { id, userId } });
      if (!conversation) {
        throw new NotFoundException('Conversation not found');
      }

      await tx.auditLog.create({
        data: {
          action: AuditAction.DELETE_CONVERSATION,
          userId,
          entity: 'Conversation',
          entityId: conversation.id,
        },
      });
      await tx.conversation.delete({ where: { id: conversation.id } });
    });
  }
}
