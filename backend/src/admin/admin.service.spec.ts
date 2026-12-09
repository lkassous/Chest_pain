import { AuditAction, MessageRole } from '../generated/prisma/postgres/client.js';
import { describe, expect, it, vi } from 'vitest';
import { AdminService } from './admin.service.js';

describe('AdminService', () => {
  it('returns the six MVP statistics', async () => {
    const prisma = {
      user: { count: vi.fn().mockResolvedValueOnce(4).mockResolvedValueOnce(3) },
      conversation: { count: vi.fn().mockResolvedValueOnce(8).mockResolvedValueOnce(2) },
      message: { count: vi.fn().mockResolvedValueOnce(11).mockResolvedValueOnce(5) },
      auditLog: { count: vi.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(4).mockResolvedValueOnce(1).mockResolvedValueOnce(2) },
    };
    const service = new AdminService(prisma as never);

    await expect(service.getStats()).resolves.toEqual({
      totalUsers: 4,
      activeUsers: 3,
      totalConversations: 11,
      totalQuestions: 15,
      conversationsToday: 3,
      questionsToday: 7,
    });
    expect(prisma.message.count).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ role: MessageRole.USER }) }));
  });
});
