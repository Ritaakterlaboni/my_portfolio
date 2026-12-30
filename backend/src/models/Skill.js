import mongoose from 'mongoose';

const categoryPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const iconKeyPattern = /^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/;
const colorPattern = /^#[a-f\d]{6}$/i;

const skillSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
  category: { type: String, required: true, trim: true, lowercase: true, minlength: 1, maxlength: 60, match: categoryPattern },
  proficiency: { type: Number, required: true, min: 0, max: 100, validate: { validator: Number.isInteger, message: 'Proficiency must be an integer from 0 to 100.' } },
  displayOrder: { type: Number, default: 0, min: 0, validate: { validator: Number.isInteger, message: 'Display order must be a non-negative integer.' } },
  active: { type: Boolean, default: true, required: true },
  // These presentation fields preserve the existing SkillsSection content for
  // a later frontend migration without storing React components in MongoDB.
  description: { type: String, trim: true, default: '', maxlength: 240 },
  iconKey: { type: String, trim: true, lowercase: true, default: '', maxlength: 60, match: iconKeyPattern },
  color: { type: String, trim: true, default: '#6366f1', match: colorPattern },
  progressColor: { type: String, trim: true, default: '#6366f1', match: colorPattern },
}, { timestamps: true });

skillSchema.index(
  { name: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 }, name: 'skill_name_unique_case_insensitive' }
);
skillSchema.index({ active: 1, displayOrder: 1, category: 1, name: 1 }, { name: 'skill_public_order' });
skillSchema.index({ category: 1, displayOrder: 1, name: 1 }, { name: 'skill_category_order' });

const Skill = mongoose.models.Skill || mongoose.model('Skill', skillSchema);

export { categoryPattern, colorPattern, iconKeyPattern };
export default Skill;
