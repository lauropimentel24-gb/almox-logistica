// Canal simples para a tela de leitura devolver o código lido para quem a abriu.
type Listener = (code: string) => void;
let listener: Listener | null = null;

export const scanBus = {
  listen(fn: Listener) {
    listener = fn;
    return () => {
      if (listener === fn) listener = null;
    };
  },
  emit(code: string): boolean {
    if (!listener) return false;
    const l = listener;
    listener = null;
    l(code);
    return true;
  },
};
