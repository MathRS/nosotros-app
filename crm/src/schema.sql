CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  senha_hash TEXT NOT NULL, perfil TEXT NOT NULL CHECK(perfil IN ('admin','instalador')),
  ativo INTEGER NOT NULL DEFAULT 1, criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessoes (
  token_hash TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id), expira_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS clientes (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, telefone TEXT, email TEXT, endereco TEXT, observacoes TEXT,
  criado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS negocios (
  id INTEGER PRIMARY KEY, cliente_id INTEGER NOT NULL REFERENCES clientes(id), titulo TEXT NOT NULL,
  quadro TEXT NOT NULL CHECK(quadro IN ('vendas','obra')), etapa TEXT NOT NULL,
  etapa_desde TEXT NOT NULL, etapa_antes_andon TEXT, motivo_andon TEXT,
  valor_centavos INTEGER NOT NULL DEFAULT 0, comodos TEXT, dispositivos TEXT NOT NULL DEFAULT '[]',
  etiquetas TEXT NOT NULL DEFAULT '[]', data_instalacao TEXT, prazo TEXT,
  horas_estimadas REAL, responsavel_id INTEGER REFERENCES usuarios(id), participante_id INTEGER REFERENCES usuarios(id),
  arquivado_em TEXT, motivo_arquivo TEXT, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS atividades (
  id INTEGER PRIMARY KEY, negocio_id INTEGER REFERENCES negocios(id), cliente_id INTEGER REFERENCES clientes(id),
  tipo TEXT NOT NULL CHECK(tipo IN ('nota','followup','manutencao')), texto TEXT NOT NULL,
  vencimento TEXT, concluida INTEGER NOT NULL DEFAULT 0, automatica INTEGER NOT NULL DEFAULT 0,
  autor_id INTEGER REFERENCES usuarios(id), criado_em TEXT NOT NULL,
  CHECK(negocio_id IS NOT NULL OR cliente_id IS NOT NULL));
CREATE TABLE IF NOT EXISTS apontamentos (
  id INTEGER PRIMARY KEY, negocio_id INTEGER NOT NULL REFERENCES negocios(id),
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id), data TEXT NOT NULL,
  inicio TEXT, fim TEXT, horas REAL, observacao TEXT);
CREATE INDEX IF NOT EXISTS idx_negocios_quadro_etapa ON negocios(quadro, etapa);
CREATE INDEX IF NOT EXISTS idx_atividades_vencimento ON atividades(vencimento);
CREATE INDEX IF NOT EXISTS idx_apontamentos_negocio_data ON apontamentos(negocio_id, data);
