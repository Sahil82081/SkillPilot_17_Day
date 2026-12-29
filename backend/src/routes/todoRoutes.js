import { Router } from 'express';
import mongoose from 'mongoose';
import Todo from '../models/Todo.js';
import { verifyToken } from '../middleware/authMiddleware.js';
import { emitTodoCreated, emitTodoDeleted } from '../socket.js';

const router = Router();

// GET /todos - protected route returning all todos
router.get('/', verifyToken, async (_req, res, next) => {
  try {
    const todos = await Todo.find().sort({ createdAt: 1 });
    return res.status(200).json({ todos });
  } catch (err) {
    return next(err);
  }
});

// POST /todos - protected route creating a new todo
router.post('/', verifyToken, async (req, res, next) => {
  try {
    const { title, completed = false } = req.body ?? {};

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({
        message: 'A non-empty todo title is required.',
      });
    }

    const todo = await Todo.create({
      title: title.trim(),
      completed: Boolean(completed),
      createdBy: req.user.username,
    });

    emitTodoCreated(todo.toJSON());

    return res.status(201).json({ todo });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const firstError = Object.values(err.errors)[0]?.message || 'Validation failed.';
      return res.status(400).json({ message: firstError });
    }
    return next(err);
  }
});

// DELETE /todos/:id - protected route removing a todo by id
router.delete('/:id', verifyToken, async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: 'Invalid todo ID format.',
      });
    }

    const removed = await Todo.findByIdAndDelete(id);

    if (!removed) {
      return res.status(404).json({
        message: 'Todo not found.',
      });
    }

    const deletedId = removed._id.toString();
    emitTodoDeleted(deletedId);

    return res.status(200).json({
      message: 'Todo deleted successfully.',
      id: deletedId,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
