// O conteúdo fica no KeepAlive. Invalidar a chave desmonta a cópia em memória.
export function draftWindow(state) {
  let deadline = 0;
  let timer;
  function discard() {
    clearTimeout(timer);
    deadline = 0;
    state.owner = '';
    state.generation++;
  }
  function check() {
    if (deadline && Date.now() >= deadline) discard();
  }
  function suspend() {
    if (!state.owner || deadline) return;
    deadline = Date.now() + 15 * 60000;
    timer = setTimeout(check, 15 * 60000);
  }
  function resume(owner) {
    check();
    if (state.owner && state.owner !== owner) discard();
    clearTimeout(timer);
    deadline = 0;
    state.owner = owner;
  }
  return { discard, suspend, resume, check };
}
