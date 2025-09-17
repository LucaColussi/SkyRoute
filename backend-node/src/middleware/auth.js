import jwt from 'jsonwebtoken';

export function authRequired(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Token JWT mancante o non valido' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET_KEY || 'super-secret-key-temporaneo');
    req.user = payload;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Token JWT non valido' });
  }
}

export function issueTokens(identity) {
  const secret = process.env.JWT_SECRET_KEY || 'super-secret-key-temporaneo';
  const accessToken = jwt.sign({ sub: identity }, secret, { expiresIn: '24h' });
  const refreshToken = jwt.sign({ sub: identity, type: 'refresh' }, secret, { expiresIn: '30d' });
  return { accessToken, refreshToken };
}

