import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification } from './entities/notification.entity';

@Injectable()
export class NotificationService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
  ) {}

  // [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
  // Finding 4] A notification's userId is its recipient -- there is no
  // legitimate business case for any role to browse another employee's
  // private notification inbox, so this is unconditionally self-scoped
  // (no elevated-role bypass, unlike team-members/expense-claims/kpi).
  findAllForRecipient(userId: string): Promise<Notification[]> {
    return this.notificationRepository.find({ where: { userId }, order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<Notification | null> {
    return this.notificationRepository.findOne({ where: { id } });
  }

  // claude_prompt.txt ("v234 -- Implement Notification Read API"):
  // ownership is checked here, in the service, not only by the
  // controller passing the right id through -- same reasoning this
  // codebase's own requisitions.service.ts updateRequisition() already
  // follows for its own ownership check. The existence check runs first
  // (404 for a nonexistent id, regardless of who is asking), then the
  // ownership comparison (403 before any mutation) -- no override for
  // any role, matching this task's own "do not introduce an
  // administrative ownership override."  The UPDATE itself is additionally
  // scoped by `userId` (not just `id`) as a second, defense-in-depth
  // guard -- it can never touch a row it has not already confirmed is
  // owned by this caller.
  async markAsRead(id: string, userId: string): Promise<Notification> {
    const existing = await this.notificationRepository.findOne({ where: { id } });
    if (!existing) throw new NotFoundException(`Notification ${id} not found`);
    if (existing.userId !== userId) {
      throw new ForbiddenException('You can only mark your own notifications as read');
    }
    if (!existing.isRead) {
      await this.notificationRepository.update({ id, userId }, { isRead: true });
      return (await this.findOne(id))!;
    }
    return existing;
  }

  // claude_prompt.txt ("v234 -- Implement Notification Read API"):
  // `userId` comes only from the authenticated caller (@CurrentUser()),
  // never from client input, so this UPDATE's own WHERE clause is the
  // ownership boundary -- it can only ever match rows belonging to the
  // caller, and only the ones still unread. Naturally idempotent: a
  // repeated call simply matches zero rows the second time and reports
  // updated: 0, never an error.
  async markAllAsRead(userId: string): Promise<{ updated: number }> {
    const result = await this.notificationRepository.update({ userId, isRead: false }, { isRead: true });
    return { updated: result.affected ?? 0 };
  }
}
