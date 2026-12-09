import { describe, expect, it, vi } from 'vitest';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  it('updates only the supplied public profile fields and omits passwordHash', async () => {
    const update = vi.fn().mockResolvedValue({
      id: 'user-id', firstName: 'Updated', lastName: 'Name', email: 'user@example.test', role: 'USER', isActive: true, createdAt: new Date(), updatedAt: new Date(), lastLoginAt: null,
    });
    const service = new UsersService({ user: { update } } as never);

    const user = await service.updateProfile('user-id', { firstName: 'Updated', lastName: 'Name' });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'user-id' },
      data: { firstName: 'Updated', lastName: 'Name' },
      select: expect.objectContaining({ id: true, email: true }),
    }));
    expect('passwordHash' in user).toBe(false);
  });
});
