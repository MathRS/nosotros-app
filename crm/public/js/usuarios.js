import { api, sessao, mensagemErro } from './api.js';
import { el, aviso, dialogo, campoForm, mostrarErros } from './ui.js';

export async function renderUsuarios(alvo) {
  const usuarios = await api('GET', '/api/usuarios');
  const recarregar = () => renderUsuarios(alvo);
  const alterar = async (u, corpo, ok) => {
    try { await api('PATCH', `/api/usuarios/${u.id}`, corpo); aviso(ok, 'ok'); } catch (e) { aviso(mensagemErro(e)); }
    await recarregar(); // reverte o controle se o servidor recusou
  };

  const linha = (u) => {
    const perfil = el('select', { 'aria-label': `Perfil de ${u.nome}`, value: u.perfil },
      el('option', { value: 'admin', text: 'Admin' }), el('option', { value: 'instalador', text: 'Instalador' }));
    perfil.addEventListener('change', () => alterar(u, { perfil: perfil.value }, 'Perfil alterado'));
    return el('tr', { class: u.ativo ? '' : 'linha-inativa' },
      el('td', { text: u.nome + (u.id === sessao.usuario.id ? ' (você)' : '') }), el('td', { text: u.email }), el('td', {}, perfil),
      el('td', { text: u.ativo ? 'Ativo' : 'Inativo' }),
      el('td', {}, el('div', { class: 'acoes' },
        el('button', { type: 'button', class: 'botao botao--leve botao--peq', text: u.ativo ? 'Desativar' : 'Ativar', onclick: () => alterar(u, { ativo: !u.ativo }, u.ativo ? 'Usuário desativado' : 'Usuário ativado') }),
        el('button', { type: 'button', class: 'botao botao--leve botao--peq', text: 'Redefinir senha', onclick: () => redefinir(u) }))));
  };

  async function redefinir(u) {
    const senha = el('input', { name: 'senha', type: 'password', autocomplete: 'new-password', minlength: '10', required: true });
    const erros = {}; const geral = el('p', { class: 'erro-form', role: 'alert' });
    const corpo = el('div', { class: 'dialogo__grade' }, campoForm(erros, 'Nova senha (mín. 10 caracteres)', 'senha', senha, true), geral);
    const r = await dialogo(`Redefinir senha de ${u.nome}`, corpo, {
      confirmar: 'Redefinir',
      aoConfirmar: async () => { try { await api('PATCH', `/api/usuarios/${u.id}`, { senha: senha.value }); return true; } catch (e) { mostrarErros(erros, geral, e); return null; } },
    });
    if (r) aviso('Senha redefinida', 'ok');
  }

  async function novo() {
    const erros = {}; const geral = el('p', { class: 'erro-form', role: 'alert' });
    const nome = el('input', { name: 'nome', required: true, maxlength: '120' });
    const email = el('input', { name: 'email', type: 'email', required: true, autocomplete: 'off' });
    const senha = el('input', { name: 'senha', type: 'password', required: true, minlength: '10', autocomplete: 'new-password' });
    const perfil = el('select', { name: 'perfil', value: 'instalador' }, el('option', { value: 'instalador', text: 'Instalador' }), el('option', { value: 'admin', text: 'Admin' }));
    const corpo = el('div', { class: 'dialogo__grade' },
      campoForm(erros, 'Nome', 'nome', nome, true), campoForm(erros, 'E-mail', 'email', email, true),
      campoForm(erros, 'Senha (mín. 10 caracteres)', 'senha', senha), campoForm(erros, 'Perfil', 'perfil', perfil), geral);
    const r = await dialogo('Novo usuário', corpo, {
      confirmar: 'Criar',
      aoConfirmar: async () => {
        try { return await api('POST', '/api/usuarios', { nome: nome.value.trim(), email: email.value.trim(), senha: senha.value, perfil: perfil.value }); } catch (e) { mostrarErros(erros, geral, e); return null; }
      },
    });
    if (r) { aviso('Usuário criado', 'ok'); await recarregar(); }
  }

  alvo.replaceChildren(
    el('div', { class: 'barra' }, el('h1', { class: 'barra__titulo', text: 'Usuários' }),
      el('button', { type: 'button', class: 'botao botao--primario barra__novo', text: 'Novo usuário', onclick: novo })),
    el('div', { class: 'tabela-rolagem' }, el('table', { class: 'tabela' },
      el('thead', {}, el('tr', {}, ['Nome', 'E-mail', 'Perfil', 'Situação', ''].map((t) => el('th', { scope: 'col', text: t })))),
      el('tbody', {}, usuarios.map(linha)))));
}
