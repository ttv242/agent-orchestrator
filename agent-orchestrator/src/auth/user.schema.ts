import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type UserDocument = HydratedDocument<User>;
export type UserApprovalStatus = 'pending' | 'approved' | 'blacklisted';

@Schema({ timestamps: true, collection: 'users' })
export class User {
  @Prop({ required: true, unique: true, index: true })
  googleId!: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email!: string;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ default: '' })
  picture!: string;

  @Prop({ default: 'operator' })
  role!: string;

  @Prop({
    type: String,
    enum: ['pending', 'approved', 'blacklisted'],
    default: 'pending',
    index: true,
  })
  status!: UserApprovalStatus;

  @Prop({ type: Date, default: null })
  approvedAt!: Date | null;

  @Prop({ type: Date, default: null })
  blacklistedAt!: Date | null;

  @Prop({ default: '' })
  blacklistedReason!: string;

  @Prop({ default: () => new Date() })
  lastLoginAt!: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
