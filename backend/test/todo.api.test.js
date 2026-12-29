import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { config } from '../src/config.js';
import { connectDB, disconnectDB } from '../src/db.js';
import Todo from '../src/models/Todo.js';

let mongoServer;
let authToken;

async function getAuthToken() {
  const res = await request(app).post('/login').send({
    username: config.staticUser.username,
    password: config.staticUser.password,
  });
  expect(res.status).toBe(200);
  return res.body.token;
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());
  authToken = await getAuthToken();
});

afterEach(async () => {
  await Todo.deleteMany({});
});

afterAll(async () => {
  await disconnectDB();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('Todo API CRUD Endpoints (in-memory MongoDB)', () => {
  it('rejects unauthenticated GET, POST, and DELETE /todos with 401', async () => {
    const getRes = await request(app).get('/todos');
    expect(getRes.status).toBe(401);

    const postRes = await request(app).post('/todos').send({ title: 'Blocked task' });
    expect(postRes.status).toBe(401);

    const fakeId = new mongoose.Types.ObjectId().toString();
    const deleteRes = await request(app).delete(`/todos/${fakeId}`);
    expect(deleteRes.status).toBe(401);
  });

  it('GET /todos returns 200 with an empty array initially', async () => {
    const res = await request(app)
      .get('/todos')
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(res.body.todos).toEqual([]);
  });

  it('GET /todos returns 200 with all saved todos', async () => {
    await Todo.create([
      { title: 'First todo', completed: true, createdBy: 'admin' },
      { title: 'Second todo', completed: false, createdBy: 'admin' },
    ]);

    const res = await request(app)
      .get('/todos')
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(res.body.todos).toHaveLength(2);
    expect(res.body.todos[0].title).toBe('First todo');
    expect(res.body.todos[0].completed).toBe(true);
    expect(res.body.todos[1].title).toBe('Second todo');
    expect(res.body.todos[1].completed).toBe(false);
  });

  it('POST /todos returns 201 and persists a new todo', async () => {
    const res = await request(app)
      .post('/todos')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ title: '  Write integration tests  ', completed: false });

    expect(res.status).toBe(201);
    expect(res.body.todo).toBeDefined();
    expect(res.body.todo.id).toBeDefined();
    expect(res.body.todo.title).toBe('Write integration tests');
    expect(res.body.todo.completed).toBe(false);
    expect(res.body.todo.createdBy).toBe(config.staticUser.username);

    const saved = await Todo.findById(res.body.todo.id);
    expect(saved).not.toBeNull();
    expect(saved.title).toBe('Write integration tests');
  });

  it('POST /todos returns 400 for missing or whitespace-only title', async () => {
    const missing = await request(app)
      .post('/todos')
      .set('Authorization', `Bearer ${authToken}`)
      .send({});
    expect(missing.status).toBe(400);

    const blank = await request(app)
      .post('/todos')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ title: '   ' });
    expect(blank.status).toBe(400);
  });

  it('POST /todos returns 400 when title exceeds 200 characters', async () => {
    const res = await request(app)
      .post('/todos')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ title: 'a'.repeat(201) });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/200/);
  });

  it('DELETE /todos/:id returns 200 and removes the todo from MongoDB', async () => {
    const created = await Todo.create({
      title: 'Delete me',
      createdBy: config.staticUser.username,
    });

    const res = await request(app)
      .delete(`/todos/${created._id}`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Todo deleted successfully.');
    expect(res.body.id).toBe(created._id.toString());

    const found = await Todo.findById(created._id);
    expect(found).toBeNull();
  });

  it('DELETE /todos/:id returns 404 when todo does not exist', async () => {
    const nonExistentId = new mongoose.Types.ObjectId().toString();
    const res = await request(app)
      .delete(`/todos/${nonExistentId}`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Todo not found.');
  });

  it('DELETE /todos/:id returns 400 for an invalid ObjectId format', async () => {
    const res = await request(app)
      .delete('/todos/not-a-valid-id')
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/invalid todo id/i);
  });
});
