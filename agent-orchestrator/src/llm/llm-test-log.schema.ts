import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type LlmTestLogDocument = HydratedDocument<LlmTestLog>;

@Schema({ timestamps: true, collection: 'llm_test_logs' })
export class LlmTestLog {
  @Prop({ required: true })
  model!: string;

  @Prop({ required: true })
  prompt!: string;

  @Prop({ required: true })
  output!: string;

  @Prop({ required: true })
  latencyMs!: number;
}

export const LlmTestLogSchema = SchemaFactory.createForClass(LlmTestLog);
