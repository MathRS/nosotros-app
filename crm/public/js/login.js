// Login usa fetch direto: aqui o 401 é "senha errada", não "sessão expirada".
const form = document.getElementById('form-login');
const erro = document.getElementById('erro-login');

form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  erro.textContent = '';
  const email = form.email.value.trim();
  const senha = form.senha.value;
  if (!email || !senha) { erro.textContent = 'Informe e-mail e senha.'; return; }
  const botao = form.querySelector('button');
  botao.disabled = true;
  try {
    const r = await fetch('/api/sessao', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, senha }),
    });
    if (r.ok) { location.href = '/'; return; }
    const d = await r.json().catch(() => ({}));
    if (r.status === 429) erro.textContent = `Muitas tentativas. Tente de novo em ${Math.ceil((d.tentarEmSegundos || 900) / 60)} min.`;
    else erro.textContent = d.erro || 'Não foi possível entrar.';
  } catch {
    erro.textContent = 'Sem conexão com o servidor.';
  } finally {
    botao.disabled = false;
  }
});
