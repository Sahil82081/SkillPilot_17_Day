import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDB, disconnectDB } from '../src/db.js';
import Todo from '../src/models/Todo.js';

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());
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

describe('Todo Mongoose Model Validation', () => {
  it('saves a valid todo with default values', async () => {
    const todo = await Todo.create({ title: '  Learn Jest  ' });
    const json = todo.toJSON();

    expect(json.id).toBeDefined();
    expect(json._id).toBeUndefined();
    expect(json.__v).toBeUndefined();
    expect(json.title).toBe('Learn Jest');
    expect(json.completed).toBe(false);
    expect(json.createdBy).toBe('admin');
    expect(json.createdAt).toBeDefined();
  });

  it('fails validation when title is missing', async () => {
    const todo = new Todo({});
    await expect(todo.validate()).rejects.toThrow(/title/i);
  });

  it('fails validation when title is only whitespace', async () => {
    const todo = new Todo({ title: '   ' });
    await expect(todo.validate()).rejects.toThrow(/title/i);
  });

  it('fails validation when title exceeds 200 characters', async () => {
    const todo = new Todo({ title: 'x'.repeat(201) });
    await expect(todo.validate()).rejects.toThrow(/200/);
  });
});
