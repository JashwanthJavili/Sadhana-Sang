/**
 * Chats are stored as plain text (protected by database access rules), like Instagram DMs.
 * Messages written by an earlier "encrypted" build are recognised and shown as a placeholder.
 */
export const OLD_MESSAGE = 'Older message can’t be shown';

export const isChatCiphertext = (text: string): boolean => text.startsWith('e2e2:') || /^[A-Za-z0-9+/=]{60,}$/.test(text);

export async function readChatMessage(text: string, _myUid?: string): Promise<string> {
  return isChatCiphertext(text) ? OLD_MESSAGE : text;
}
