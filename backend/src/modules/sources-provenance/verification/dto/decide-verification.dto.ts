import { IsIn, IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';
import { VERIFICATION_DECISIONS, type VerificationDecision } from '../verification-status';

/** Body of `PATCH /verifications/:id`. A rejection must explain what is wrong. */
export class DecideVerificationDto {
  @IsIn(VERIFICATION_DECISIONS)
  status!: VerificationDecision;

  /** Required when rejecting; optional when verifying. */
  @ValidateIf((o: DecideVerificationDto) => o.status === 'rejected' || o.notes !== undefined)
  @IsString()
  @IsNotEmpty({ message: 'notes are required when rejecting' })
  @MaxLength(2000)
  notes?: string;
}
