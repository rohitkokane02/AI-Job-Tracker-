const prisma = require('../config/db');

/**
 * @desc    Get user notifications
 * @route   GET /api/v1/notifications
 * @access  Private
 */
const getNotifications = async (req, res, next) => {
  const { unreadOnly } = req.query;

  try {
    const filters = {
      userId: req.user.id,
    };

    if (unreadOnly === 'true') {
      filters.isRead = false;
    }

    const notifications = await prisma.notification.findMany({
      where: filters,
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      count: notifications.length,
      data: notifications,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Mark a notification as read
 * @route   PATCH /api/v1/notifications/:id/read
 * @access  Private
 */
const markNotificationRead = async (req, res, next) => {
  const { id } = req.params;

  try {
    const notification = await prisma.notification.findFirst({
      where: { id, userId: req.user.id },
    });

    if (!notification) {
      return res.status(404).json({
        success: false,
        error: { message: 'Notification not found.' },
      });
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Mark all notifications as read
 * @route   PATCH /api/v1/notifications/read-all
 * @access  Private
 */
const markAllRead = async (req, res, next) => {
  try {
    const updateResult = await prisma.notification.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true },
    });

    res.status(200).json({
      success: true,
      message: `${updateResult.count} notifications marked as read.`,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getNotifications,
  markNotificationRead,
  markAllRead,
};
