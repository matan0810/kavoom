const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export const isRoomCode = (text: string) => /^[A-Z]{4}$/.test(text);

export function newRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) code += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  return code;
}
