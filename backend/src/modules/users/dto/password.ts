import { applyDecorators } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';

/** Password rules shared by registration and admin-created accounts. The upper bound keeps hashing cheap to reject. */
export const IsPassword = () => applyDecorators(IsString(), MinLength(8), MaxLength(128));
