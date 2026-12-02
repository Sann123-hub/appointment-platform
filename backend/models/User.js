const mongoose = require('mongoose');

const ROLES = ['customer', 'admin'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    password: { type: String, required: true },
    phone: { type: String, trim: true, maxlength: 24, default: '' },
    // Self-registration always creates a customer; admins come from the seed.
    role: { type: String, enum: ROLES, default: 'customer', index: true },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

userSchema.methods.toPublic = function toPublic() {
  return { id: String(this._id), name: this.name, email: this.email, role: this.role, phone: this.phone };
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
