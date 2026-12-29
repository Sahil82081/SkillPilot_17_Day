import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { config } from '../src/config.js';

describe('Auth & Health Endpoints', () => {
  it('GET /health returns 200 ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /login returns 400 when credentials are missing', async () => {
    const res = await request(app).post('/login').send({ username: '' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/required/i);
  });

  it('POST /login returns 401 for invalid credentials', async () => {
    const res = await request(app).post('/login').send({
      username: config.staticUser.username,
      password: 'wrong-password',
    });
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/invalid/i);
  });

  it('POST /login validates static user and returns a signed JWT token', async () => {
    const res = await request(app).post('/login').send({
      username: config.staticUser.username,
      password: config.staticUser.password,
    });
    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user.username).toBe(config.staticUser.username);

    const decoded = jwt.verify(res.body.token, config.jwtSecret);
    expect(decoded.username).toBe(config.staticUser.username);
  });

  it('rejects malformed, invalid, and expired JWT tokens with 401', async () => {
    const malformed = await request(app)
      .get('/todos')
      .set('Authorization', 'Basic abc123');
    expect(malformed.status).toBe(401);

    const invalid = await request(app)
      .get('/todos')
      .set('Authorization', 'Bearer not-a-valid-token');
    expect(invalid.status).toBe(401);
    expect(invalid.body.message).toMatch(/invalid/i);

    const expiredToken = jwt.sign(
      { sub: 'user-1', username: 'admin', role: 'user' },
      config.jwtSecret,
      { expiresIn: -10 }
    );
    const expired = await request(app)
      .get('/todos')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expired.status).toBe(401);
    expect(expired.body.message).toMatch(/expired/i);
  });
});
