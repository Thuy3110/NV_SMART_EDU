import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFeedbackDto } from './dto/create-feedback.dto';
import { ReplyFeedbackDto } from './dto/reply-feedback.dto';

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN', 'SUPER USER'];

type CreateNotificationInput = {
  recipientId: number;
  senderId?: number | null;
  type: string;
  title: string;
  message: string;
  link?: string | null;
};

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async notifyUser(input: CreateNotificationInput) {
    return this.prisma.notification.create({
      data: {
        recipientId: input.recipientId,
        senderId: input.senderId ?? null,
        type: input.type,
        title: input.title,
        message: input.message,
        link: input.link ?? null,
      },
    });
  }

  async notifyAdmins(input: Omit<CreateNotificationInput, 'recipientId'>) {
    const admins = await this.prisma.user.findMany({
      where: {
        isActive: true,
        role: { in: ADMIN_ROLES },
      },
      select: { id: true },
    });

    const recipientIds = admins
      .map((admin) => admin.id)
      .filter((id) => id !== input.senderId);

    if (recipientIds.length === 0) return { count: 0 };

    return this.prisma.notification.createMany({
      data: recipientIds.map((recipientId) => ({
        recipientId,
        senderId: input.senderId ?? null,
        type: input.type,
        title: input.title,
        message: input.message,
        link: input.link ?? null,
      })),
    });
  }

  async listForUser(userId: number) {
    const [notifications, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { recipientId: userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: {
          sender: {
            select: { id: true, fullName: true, username: true, role: true },
          },
        },
      }),
      this.prisma.notification.count({
        where: { recipientId: userId, isRead: false },
      }),
    ]);

    return { notifications, unreadCount };
  }

  async markAsRead(userId: number, notificationId: number) {
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, recipientId: userId },
    });
    if (!notification) {
      throw new NotFoundException('Không tìm thấy thông báo.');
    }

    if (!notification.isRead) {
      await this.prisma.notification.update({
        where: { id: notification.id },
        data: { isRead: true, readAt: new Date() },
      });

      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, role: true },
      });
      const normalizedRole = user?.role?.trim().toUpperCase() ?? '';
      if (
        user &&
        !ADMIN_ROLES.includes(normalizedRole) &&
        notification.type !== 'LECTURER_READ_NOTIFICATION'
      ) {
        await this.notifyAdmins({
          senderId: user.id,
          type: 'LECTURER_READ_NOTIFICATION',
          title: 'Giảng viên đã đọc thông báo',
          message: `${user.fullName} đã đọc thông báo: "${notification.title}".`,
          link: '/admin/assignments',
        });
      }
    }

    return { message: 'Đã đánh dấu đã đọc.' };
  }

  async markAllAsRead(userId: number) {
    const result = await this.prisma.notification.updateMany({
      where: { recipientId: userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });

    if (result.count > 0) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, role: true },
      });
      const normalizedRole = user?.role?.trim().toUpperCase() ?? '';
      if (user && !ADMIN_ROLES.includes(normalizedRole)) {
        await this.notifyAdmins({
          senderId: user.id,
          type: 'LECTURER_READ_NOTIFICATION',
          title: 'Giảng viên đã đọc thông báo',
          message: `${user.fullName} đã đọc ${result.count} thông báo mới.`,
          link: '/admin/assignments',
        });
      }
    }

    return { message: 'Đã đánh dấu tất cả thông báo là đã đọc.', count: result.count };
  }

  async submitFeedback(userId: number, dto: CreateFeedbackDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, username: true },
    });
    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản người dùng.');
    }

    const subject = dto.subject?.trim();
    const title = subject
      ? `Phản ánh từ ${user.fullName}: ${subject}`
      : `Phản ánh từ ${user.fullName}`;

    await this.notifyAdmins({
      senderId: user.id,
      type: 'LECTURER_FEEDBACK',
      title,
      message: `${user.fullName} (@${user.username}): ${dto.content.trim()}`,
      link: '/admin/assignments',
    });

    return { message: 'Đã gửi phản ánh tới quản trị viên.' };
  }

  async replyToNotification(
    adminUserId: number,
    notificationId: number,
    dto: ReplyFeedbackDto,
  ) {
    const admin = await this.prisma.user.findUnique({
      where: { id: adminUserId },
      select: { id: true, fullName: true, username: true, role: true },
    });
    const role = admin?.role?.trim().toUpperCase() ?? '';
    if (!admin || !ADMIN_ROLES.includes(role)) {
      throw new ForbiddenException('Chỉ quản trị viên mới có quyền phản hồi.');
    }

    const original = await this.prisma.notification.findFirst({
      where: { id: notificationId, recipientId: adminUserId },
      include: {
        sender: { select: { id: true, fullName: true } },
      },
    });
    if (!original || !original.senderId) {
      throw new NotFoundException('Không tìm thấy phản ánh cần phản hồi.');
    }

    if (!original.isRead) {
      await this.prisma.notification.update({
        where: { id: original.id },
        data: { isRead: true, readAt: new Date() },
      });
    }

    await this.notifyUser({
      recipientId: original.senderId,
      senderId: admin.id,
      type: 'ADMIN_FEEDBACK_REPLY',
      title: `Phản hồi từ Quản trị viên`,
      message: `${admin.fullName}: ${dto.content.trim()}`,
      link: '/lecturer',
    });

    return {
      message: `Đã gửi phản hồi tới ${original.sender?.fullName || 'giảng viên'}.`,
    };
  }
}
