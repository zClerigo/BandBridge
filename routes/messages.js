import { Router } from 'express';
import { messaging, notificationsData } from '../data/index.js';
import { requireAuthentication } from '../middleware/authentication.js';

const router = Router();
const timeFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });

function renderError(res, status, message) {
  return res.status(status).render('messages/error', { title: 'Messages', message });
}

function handleMessagingError(error, res) {
  if (error instanceof messaging.MessagingError) return renderError(res, error.status, error.message);

  console.error('Unable to complete messaging request.', error?.name);
  return renderError(res, 500, 'Messages are temporarily unavailable. Please try again.');
}

router.use(requireAuthentication);

router.get('/', async (req, res) => {
  try {
    const conversations = await messaging.getConversationsForUser(req.session.user.id);
    res.render('messages/index', {
      title: 'Messages',
      conversations: conversations.map(({ otherUser, latestMessage }) => ({
        otherUser,
        preview: latestMessage.content.length > 120 ? `${latestMessage.content.slice(0, 120)}…` : latestMessage.content,
        timestamp: latestMessage.createdAt.toISOString(),
        displayTime: timeFormat.format(latestMessage.createdAt)
      }))
    });
  } catch (error) {
    return handleMessagingError(error, res);
  }
});

router.get('/:userId', async (req, res) => {
  try {
    const userId = req.session.user.id;
    const { otherUser, messages, canSend } = await messaging.getConversation(userId, req.params.userId);
    res.render('messages/conversation', {
      title: `Conversation with ${otherUser.name}`,
      otherUser,
      canSend,
      unavailableMessage: messaging.messagingUnavailableMessage,
      maxMessageLength: messaging.maxMessageLength,
      messages: messages.map((message) => ({
        content: message.content,
        timestamp: message.createdAt.toISOString(),
        displayTime: timeFormat.format(message.createdAt),
        sent: message.senderId === userId
      }))
    });
  } catch (error) {
    return handleMessagingError(error, res);
  }
});

router.post('/:userId', async (req, res) => {
  try {
    const message = await messaging.sendMessage(req.session.user.id, req.params.userId, req.body?.content);
    const senderName = req.session.user.firstName + ' ' + req.session.user.lastName;
    await notificationsData.notify(message.recipientId, message.senderId, 'message', senderName + ' sent you a message.', message.id);
    return res.redirect(303, `/messages/${message.recipientId}`);
  } catch (error) {
    return handleMessagingError(error, res);
  }
});

export function handleMessagingRequestError(error, _req, res, next) {
  if (error.status >= 400 && error.status < 500) {
    return renderError(res, error.status, 'The messaging request could not be read. Check your input and try again.');
  }
  return next(error);
}

export default router;
