import { inlineSpans, layoutMessageText, messageBlocks } from './message-layout';

describe('message layout', () => {
  it('puts inline numbered questions on their own lines', () => {
    expect(
      messageBlocks(
        'Olá! Pode nos confirmar: 1) O módulo consta? 2) Quando começou? 3) Todos os usuários?\n\nMensagem do assistente.',
      ),
    ).toEqual([
      { kind: 'paragraph', lines: ['Olá! Pode nos confirmar:'] },
      { kind: 'ordered', items: ['O módulo consta?', 'Quando começou?', 'Todos os usuários?'] },
      { kind: 'paragraph', lines: ['Mensagem do assistente.'] },
    ]);
  });

  it('keeps numbers that are not an ordered list and line breaks inside a paragraph', () => {
    const text = 'Atualize para a versão 2. Depois reinicie 1) uma vez.';
    expect(layoutMessageText(text)).toBe(text);
    expect(messageBlocks('a\nb\n\n- x\n- y')).toEqual([
      { kind: 'paragraph', lines: ['a', 'b'] },
      { kind: 'bullets', items: ['x', 'y'] },
    ]);
  });

  it('splits bold and code runs without interpreting markup', () => {
    expect(inlineSpans('falhou com **`failed auth_failed`** no `display version` <b>x</b>')).toEqual([
      { kind: 'text', text: 'falhou com ' },
      { kind: 'strong', text: 'failed auth_failed' },
      { kind: 'text', text: ' no ' },
      { kind: 'code', text: 'display version' },
      { kind: 'text', text: ' <b>x</b>' },
    ]);
    expect(inlineSpans('sem marcação * solta')).toEqual([{ kind: 'text', text: 'sem marcação * solta' }]);
    expect(inlineSpans('')).toEqual([]);
  });

  it('keeps bold item text of an AI numbered list', () => {
    expect(messageBlocks('Sugestões:\n\n1. **Confirme** a credencial.\n2. **Teste** o acesso.')).toEqual([
      { kind: 'paragraph', lines: ['Sugestões:'] },
      { kind: 'ordered', items: ['**Confirme** a credencial.', '**Teste** o acesso.'] },
    ]);
  });
});
