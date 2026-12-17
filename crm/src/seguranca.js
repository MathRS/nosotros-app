const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-ancestors 'none'";

function cabecalhos(req, res, next) {
  res.set({
    'Content-Security-Policy': CSP,
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Content-Type-Options': 'nosniff',
  });
  next();
}

// Defesa de CSRF além do SameSite=Strict: escrita em /api só com Origin igual à origem pública.
function exigirOrigem(origem) {
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.get('Origin') === origem) return next();
    res.status(403).json({ erro: 'Origem não permitida' });
  };
}

module.exports = { cabecalhos, exigirOrigem, CSP };
