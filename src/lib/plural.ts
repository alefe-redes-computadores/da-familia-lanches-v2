/** "1 produto", "3 produtos": sem "produto(s)" na tela. */
export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
