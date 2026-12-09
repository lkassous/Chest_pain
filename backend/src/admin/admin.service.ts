import { Injectable } from '@nestjs/common';
import { AuditAction, MessageRole } from '../generated/prisma/postgres/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [totalUsers, activeUsers, storedConversations, storedQuestions, storedConversationsToday, storedQuestionsToday, guestConversations, guestQuestions, guestConversationsToday, guestQuestionsToday] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.conversation.count(),
      this.prisma.message.count({ where: { role: MessageRole.USER } }),
      this.prisma.conversation.count({ where: { createdAt: { gte: today } } }),
      this.prisma.message.count({ where: { role: MessageRole.USER, createdAt: { gte: today } } }),
      this.prisma.auditLog.count({ where: { action: AuditAction.CREATE_CONVERSATION, entity: 'PublicChat' } }),
      this.prisma.auditLog.count({ where: { action: AuditAction.SEND_MESSAGE, entity: 'PublicChat' } }),
      this.prisma.auditLog.count({ where: { action: AuditAction.CREATE_CONVERSATION, entity: 'PublicChat', createdAt: { gte: today } } }),
      this.prisma.auditLog.count({ where: { action: AuditAction.SEND_MESSAGE, entity: 'PublicChat', createdAt: { gte: today } } }),
    ]);
    const totalConversations = storedConversations + guestConversations;
    const totalQuestions = storedQuestions + guestQuestions;
    const conversationsToday = storedConversationsToday + guestConversationsToday;
    const questionsToday = storedQuestionsToday + guestQuestionsToday;
    return { totalUsers, activeUsers, totalConversations, totalQuestions, conversationsToday, questionsToday };
  }
}
