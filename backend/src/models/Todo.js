import mongoose from 'mongoose';

const todoSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'A non-empty todo title is required.'],
      trim: true,
      minlength: [1, 'A non-empty todo title is required.'],
      maxlength: [200, 'Todo title cannot exceed 200 characters.'],
    },
    completed: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: String,
      required: [true, 'Creator username is required.'],
      trim: true,
      default: 'admin',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

const Todo = mongoose.model('Todo', todoSchema);

export default Todo;
